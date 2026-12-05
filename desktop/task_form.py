from PySide6.QtCore import Signal
from PySide6.QtGui import QIntValidator
from PySide6.QtWidgets import QComboBox, QFrame, QLineEdit, QPushButton, QVBoxLayout

from ui import KINDS, choices, label, product_label


class TaskForm(QFrame):
    send_requested = Signal(dict)

    def __init__(self):
        super().__init__(objectName="panel")
        self.cells = {}
        self.catalog = {}
        self.selected_cell = None
        self.online = False
        self.busy = False
        self.product_scope = None
        layout = QVBoxLayout(self)
        layout.setContentsMargins(15, 12, 15, 14)
        layout.setSpacing(5)
        layout.addWidget(label("Новое задание", "section"))
        self.kind = QComboBox()
        for key, name in KINDS.items():
            self.kind.addItem(name, key)
        self.source = QComboBox()
        self.target = QComboBox()
        self.product = QComboBox()
        self.qty = QLineEdit(placeholderText="Введите количество")
        self.qty.setValidator(QIntValidator(1, 2147483647, self.qty))
        self.labels = {}
        for widget, title in [(self.kind, "Тип задания"), (self.source, "Откуда"),
                              (self.target, "Куда"), (self.product, "Товар"),
                              (self.qty, "Количество, ед.")]:
            field = label(title, "muted")
            field.setBuddy(widget)
            widget.setAccessibleName(title)
            self.labels[widget] = field
            layout.addWidget(field)
            layout.addWidget(widget)
        self.send = QPushButton("Создать задание", objectName="primary")
        self.send.setEnabled(False)
        layout.addSpacing(4)
        layout.addWidget(self.send)
        self.notice = label("", "notice")
        self.notice.setWordWrap(True)
        self.notice.hide()
        layout.addWidget(self.notice)
        self.send.clicked.connect(self.submit)
        self.kind.currentIndexChanged.connect(self.change_kind)
        self.source.currentIndexChanged.connect(self.update_products)
        self.change_kind()

    def message(self, text, success=False):
        self.notice.setStyleSheet("color: #19634d;" if success else "color: #874916;")
        self.notice.setText(text)
        self.notice.setVisible(bool(text))

    def set_data(self, cells, catalog):
        self.cells = {c["id"]: c for c in cells}
        self.catalog = {p["id"]: p for p in catalog}
        options = [(c["address"], c["id"]) for c in cells]
        for combo in (self.source, self.target):
            choices(combo, options, "Выберите ячейку")
        self.update_products()

    def change_kind(self):
        kind = self.kind.currentData()
        for widget, show in [(self.source, kind != "placement"), (self.target, kind != "picking")]:
            widget.setVisible(show)
            self.labels[widget].setVisible(show)
        if self.selected_cell is not None:
            self.use_cell(self.selected_cell)
        self.update_products()

    def use_cell(self, cid):
        combo = self.target if self.kind.currentData() == "placement" else self.source
        combo.setCurrentIndex(max(0, combo.findData(cid)))

    def update_products(self):
        kind = self.kind.currentData()
        source_id = self.source.currentData()
        scope = (kind, source_id if kind != "placement" else None)
        if kind == "placement":
            options = [(f"{p['name']} · {p['sku']}", p["id"]) for p in self.catalog.values()]
        else:
            cell = self.cells.get(source_id, {})
            options = [(f"{product_label(s, self.catalog)} · {s['quantity']} ед.", s["product_id"])
                       for s in cell.get("stocks", [])]
            old = self.product.currentData()
            if old is not None and scope == self.product_scope and all(pid != old for _, pid in options):
                p = self.catalog.get(old)
                if p:
                    options.append((f"{p['name']} · {p['sku']} · остаток исчерпан", old))
        self.product_scope = scope
        choices(self.product, options, "Выберите товар" if options else "Нет доступных товаров")

    def availability(self, online, busy):
        self.online, self.busy = online, busy
        self.send.setEnabled(online and not busy)
        self.send.setText("Отправка…" if busy else "Создать задание")
        for widget in self.labels:
            widget.setEnabled(not busy)

    def submit(self):
        if not self.online or self.busy:
            return
        kind = self.kind.currentData()
        payload = {"type": kind, "product_id": self.product.currentData()}
        for key, widget, needed in [("source_cell_id", self.source, kind != "placement"),
                                    ("target_cell_id", self.target, kind != "picking")]:
            if needed and widget.currentData() is None:
                self.message("Выберите " + ("исходную ячейку." if widget is self.source else "ячейку назначения."))
                return
            if needed:
                payload[key] = widget.currentData()
        if kind == "movement" and payload["source_cell_id"] == payload["target_cell_id"]:
            self.message("Для перемещения выберите две разные ячейки.")
            return
        if payload["product_id"] is None:
            self.message("Выберите товар для задания.")
            return
        if kind != "placement":
            stock = self.cells[payload["source_cell_id"]]["stocks"]
            if all(s["product_id"] != payload["product_id"] for s in stock):
                self.message("Остаток этого товара исчерпан. Выберите другой товар или ячейку.")
                return
        value = self.qty.text().strip()
        if not value.isascii() or not value.isdecimal() or not 1 <= int(value) <= 2147483647:
            self.message("Введите целое количество от 1 до 2 147 483 647.")
            return
        payload["planned_quantity"] = int(value)
        self.send_requested.emit(payload)
