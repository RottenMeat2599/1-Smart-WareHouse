import argparse
import sys
from datetime import datetime
from functools import partial
from pathlib import Path

from PySide6.QtCore import QTimer
from PySide6.QtGui import QIcon
from PySide6.QtWidgets import (
    QApplication, QFrame, QHBoxLayout, QInputDialog, QMainWindow, QMessageBox,
    QPushButton, QScrollArea, QSplitter, QTabWidget, QVBoxLayout, QWidget,
)

from api import Api, server_url
from task_form import TaskForm
from ui import KINDS, STYLE, label, product_label, rows, table
from warehouse_map import WarehouseMap


def local_time(stamp):
    return datetime.fromisoformat(stamp.replace("Z", "+00:00")).astimezone().strftime("%d.%m.%Y %H:%M:%S")


class Window(QMainWindow):
    def __init__(self, base):
        super().__init__()
        self.api = Api(base, self)
        self.snapshot = {}
        self.generation = 0
        self.reading = False
        self.online = False
        self.sending = False
        self.last_sync = ""
        self.setWindowTitle("1С Smart Warehouse — Рабочее место оператора")
        self.resize(1170, 770)
        self.setMinimumSize(820, 560)
        root = QWidget(objectName="page")
        self.setCentralWidget(root)
        layout = QVBoxLayout(root)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(0)
        top = QFrame(objectName="top")
        top_layout = QHBoxLayout(top)
        top_layout.setContentsMargins(18, 9, 18, 9)
        top_layout.addWidget(label("1С", "brand"))
        top_layout.addWidget(label("Smart Warehouse", "title"))
        top_layout.addSpacing(8)
        top_layout.addWidget(label("Рабочее место оператора", "endpoint"))
        top_layout.addStretch()
        self.endpoint = label(base, "endpoint")
        top_layout.addWidget(self.endpoint)
        self.server_btn = QPushButton("Сервер…")
        self.server_btn.clicked.connect(self.configure)
        top_layout.addWidget(self.server_btn)
        layout.addWidget(top)
        content = QVBoxLayout()
        content.setContentsMargins(16, 11, 16, 8)
        layout.addLayout(content, 1)
        self.tabs = QTabWidget()
        self.tabs.setUsesScrollButtons(False)
        content.addWidget(self.tabs)
        split = QSplitter()
        split.setHandleWidth(12)
        split.setChildrenCollapsible(False)
        self.map = WarehouseMap()
        self.map.setMinimumWidth(345)
        split.addWidget(self.map)
        side = QWidget(objectName="page")
        sidebar = QVBoxLayout(side)
        sidebar.setContentsMargins(0, 0, 3, 0)
        detail = QFrame(objectName="panel")
        detail_layout = QVBoxLayout(detail)
        detail_layout.setContentsMargins(15, 11, 15, 12)
        self.detail_title = label("Содержимое ячейки", "section")
        self.detail_text = label("Выберите ячейку на карте.", "muted")
        self.detail_text.setWordWrap(True)
        self.stock_table = table(["Товар", "Количество"], 0)
        self.stock_table.setMaximumHeight(130)
        self.stock_table.hide()
        detail_layout.addWidget(self.detail_title)
        detail_layout.addWidget(self.detail_text)
        detail_layout.addWidget(self.stock_table)
        self.use_btn = QPushButton()
        self.use_btn.clicked.connect(lambda: self.form.use_cell(self.map.selected))
        self.use_btn.hide()
        detail_layout.addWidget(self.use_btn)
        sidebar.addWidget(detail)
        self.form = TaskForm()
        sidebar.addWidget(self.form)
        sidebar.addStretch()
        scroll = QScrollArea(widgetResizable=True)
        scroll.setWidget(side)
        scroll.setMinimumWidth(315)
        split.addWidget(scroll)
        split.setSizes([745, 385])
        map_page = QWidget(objectName="page")
        map_layout = QVBoxLayout(map_page)
        map_layout.setContentsMargins(0, 9, 0, 0)
        map_layout.addWidget(split)
        self.tabs.addTab(map_page, "Склад")

        log_page = QWidget(objectName="page")
        log_layout = QVBoxLayout(log_page)
        log_layout.setContentsMargins(0, 12, 0, 0)
        log_layout.addWidget(label("Журнал операций", "heading"))
        self.log_caption = label("Ожидание данных…", "muted")
        log_layout.addWidget(self.log_caption)
        self.log = table(["Время, местное", "Операция", "Товар", "Откуда", "Куда", "Количество", "Задание"], 2)
        log_layout.addWidget(self.log)
        self.tabs.addTab(log_page, "Журнал операций")

        footer = QHBoxLayout()
        self.status = label("Подключение к серверу…", "muted")
        self.status.setWordWrap(True)
        footer.addWidget(self.status, 1)
        self.retry = QPushButton("Повторить подключение")
        self.retry.clicked.connect(self.refresh)
        self.retry.hide()
        footer.addWidget(self.retry)
        content.addLayout(footer)

        self.map.cell_selected.connect(self.select_cell)
        self.map.placement_requested.connect(self.start_placement)
        self.form.kind.currentIndexChanged.connect(self.render_detail)
        self.form.send_requested.connect(self.create_task)
        self.timer = QTimer(self)
        self.timer.setInterval(2000)
        self.timer.timeout.connect(self.refresh)
        self.timer.start()
        QTimer.singleShot(0, self.refresh)

    def configure(self):
        value, ok = QInputDialog.getText(self, "Подключение", "Адрес сервера склада", text=self.api.base)
        if not ok:
            return
        try:
            base = server_url(value)
        except ValueError as error:
            QMessageBox.warning(self, "Адрес сервера", str(error))
            return
        if base != self.api.base:
            self.generation += 1
            self.reading = self.online = False
            self.api.base = base
            self.endpoint.setText(base)
            self.snapshot = {}
            self.last_sync = ""
            self.map.set_data([], [])
            self.form.selected_cell = None
            self.form.set_data([], [])
            self.form.qty.clear()
            self.form.message("")
            self.form.availability(False, False)
            self.render_detail()
            rows(self.log, [])
            self.log_caption.setText("Ожидание данных…")
            self.status.setText("Подключение к серверу…")
        self.refresh()

    def refresh(self):
        if self.reading:
            return
        self.reading = True
        generation = self.generation
        snapshot, errors = {}, []
        routes = ("cells", "products", "operations")

        def received(route, data, error, status):
            if generation != self.generation:
                return
            items = data.get("items") if isinstance(data, dict) else None
            if not isinstance(items, list):
                errors.append(error or "Ответ не соответствует API склада.")
            snapshot[route] = items
            if len(snapshot) != len(routes):
                return
            self.reading = False
            if not errors:
                try:
                    self.display(snapshot)
                except (KeyError, ValueError, TypeError):
                    errors.append("Не удалось прочитать данные. Проверьте версию API склада.")
            self.online = not errors
            if errors:
                note = f" Показаны данные на {self.last_sync}." if self.last_sync else ""
                self.status.setText(errors[0] + note)
                self.status.setStyleSheet("color: #874916;")
            else:
                self.last_sync = datetime.now().strftime("%H:%M:%S")
                self.status.setText(f"●  На связи    ·    Обновлено в {self.last_sync}")
                self.status.setStyleSheet("color: #25614e;")
            self.retry.setVisible(not self.online)
            self.form.availability(self.online, self.sending)

        for route in routes:
            self.api.request(route, partial(received, route))

    def display(self, snapshot):
        cells, products = snapshot["cells"], snapshot["products"]
        if cells != self.snapshot.get("cells") or products != self.snapshot.get("products"):
            self.map.set_data(cells, products)
            self.form.set_data(cells, products)
            self.form.selected_cell = self.map.selected
            self.render_detail()
        ops = snapshot["operations"]
        if ops != self.snapshot.get("operations"):
            records = [(local_time(o["created_at"]), KINDS.get(o["type"], o["type"]), product_label(o, self.form.catalog),
                        o["source_address"] or "—", o["target_address"] or "—", f"{o['quantity']} ед.",
                        f"№ {o['task_id']}") for o in ops]
            rows(self.log, records)
            self.log_caption.setText(f"Подтверждённых операций: {len(ops)}   ·   Сначала новые"
                                     if ops else "Подтверждённых операций пока нет.")
        self.snapshot = snapshot

    def select_cell(self, cid):
        self.form.selected_cell = cid
        role = self.form.target if self.form.kind.currentData() == "placement" else self.form.source
        if role.currentData() is None and not self.sending:
            self.form.use_cell(cid)
        self.render_detail()

    def render_detail(self):
        cell = self.map.cells.get(self.map.selected)
        self.detail_title.setText(f"Ячейка {cell['address']}" if cell else "Содержимое ячейки")
        stocks = cell["stocks"] if cell else []
        self.detail_text.setVisible(not stocks)
        self.detail_text.setText("Ячейка пуста" if cell else "Выберите ячейку на карте.")
        self.stock_table.setVisible(bool(stocks))
        rows(self.stock_table, [(product_label(s, self.form.catalog), f"{s['quantity']} ед.") for s in stocks])
        height = self.stock_table.horizontalHeader().sizeHint().height() + 2 * self.stock_table.frameWidth()
        height += sum(self.stock_table.rowHeight(i) for i in range(len(stocks)))
        self.stock_table.setFixedHeight(min(130, height + 2))
        self.use_btn.setVisible(bool(cell))
        self.use_btn.setText("Подставить в поле «Куда»" if self.form.kind.currentData() == "placement"
                             else "Подставить в поле «Откуда»")

    def start_placement(self, pid):
        if self.sending:
            return
        self.form.kind.setCurrentIndex(self.form.kind.findData("placement"))
        self.form.product.setCurrentIndex(self.form.product.findData(pid))
        self.form.qty.setFocus()

    def create_task(self, payload):
        if self.sending or not self.online:
            return
        self.sending = True
        self.server_btn.setEnabled(False)
        self.use_btn.setEnabled(False)
        self.form.message("")
        self.form.availability(self.online, True)

        def finished(data, error, status):
            self.sending = False
            self.server_btn.setEnabled(True)
            self.use_btn.setEnabled(True)
            self.form.availability(self.online, False)
            if data and "id" in data and "status" in data:
                name = {"pending": "ожидает выполнения", "completed": "выполнено"}.get(data["status"], data["status"])
                self.form.message(f"Задание № {data['id']} создано. Статус при создании: {name}.", success=True)
                # Clear quantity so a second click cannot submit the same task.
                self.form.qty.clear()
            elif 400 <= status < 500:
                self.form.message(error)
            else:
                self.form.message((error or "Нет ответа о создании задания.") +
                                  " Перед повторной отправкой сверьте список заданий у кладовщика.")
                self.refresh()

        self.api.request("tasks", finished, payload)


def main():
    parser = argparse.ArgumentParser(description="Рабочее место оператора склада")
    parser.add_argument("--server", default="http://localhost:8080", help="адрес общего API")
    args = parser.parse_args()
    try:
        base = server_url(args.server)
    except ValueError as error:
        parser.error(str(error))
    app = QApplication(sys.argv[:1])
    app.setWindowIcon(QIcon(str(Path(__file__).with_name("warehouse.ico"))))
    app.setStyle("Fusion")
    app.setStyleSheet(STYLE)
    window = Window(base)
    window.show()
    return app.exec()


if __name__ == "__main__":
    sys.exit(main())
