from collections import defaultdict
from functools import partial

from PySide6.QtCore import Qt, Signal
from PySide6.QtWidgets import (
    QFrame, QGridLayout, QHBoxLayout, QLineEdit, QPushButton, QScrollArea,
    QVBoxLayout, QWidget,
)

from ui import label, rows, table


LOAD_BANDS = (
    ("0%", "#e7ede8"),
    ("<25%", "#d7ecd8"),
    ("25–49%", "#b9dfbd"),
    ("50–74%", "#ffe09c"),
    ("75–99%", "#f8bdac"),
    ("100%+", "#f49d92"),
    ("Нет данных", "#e1e3e5"),
)


def load_band(total, capacity):
    if not capacity or capacity <= 0:
        return None, 6
    percent = total * 100 // capacity
    band = 1 + sum(percent >= threshold for threshold in (25, 50, 75, 100)) if total else 0
    return percent, band


class WarehouseMap(QWidget):
    cell_selected = Signal(object)
    placement_requested = Signal(object)

    def __init__(self):
        super().__init__()
        self.cells = {}
        self.products = []
        self.selected = None
        self.buttons = {}
        self.matches = []
        self.structure = None
        load_style = [
            f'QPushButton#cell[loadBand="{band}"] {{ background-color: {color}; }}'
            for band, (_, color) in enumerate(LOAD_BANDS)
        ]
        load_style.append("QPushButton#heatToggle:checked { background: #d1e4da; border-color: #196658; }")
        self.setStyleSheet("\n".join(load_style))
        outer = QVBoxLayout(self)
        outer.setContentsMargins(0, 0, 0, 0)
        header = QHBoxLayout()
        header.addWidget(label("Карта склада", "heading"))
        header.addStretch()
        self.stats = label("", "muted")
        header.addWidget(self.stats)
        outer.addLayout(header)
        self.search = QLineEdit(placeholderText="Название или артикул товара…")
        self.search.setAccessibleName("Поиск товара")
        self.search.setClearButtonEnabled(True)
        outer.addWidget(self.search)
        self.results = table(["Товар", "Артикул", "Адрес", "Остаток"], 0)
        self.results.setMaximumHeight(135)
        self.results.hide()
        outer.addWidget(self.results)
        self.hint = label("", "muted")
        self.hint.hide()
        outer.addWidget(self.hint)
        legend_row = QHBoxLayout()
        self.status_legend = QWidget()
        legend = QHBoxLayout(self.status_legend)
        legend.setContentsMargins(0, 0, 0, 0)
        for caption, color in [("Занята", "#a8d1b9"), ("Пуста", "#e0e5df"), ("Найдена", "#ffcf74")]:
            dot = label("■")
            dot.setStyleSheet(f"color: {color}; font-size: 18px;")
            legend.addWidget(dot)
            legend.addWidget(label(caption, "muted"))
            legend.addSpacing(8)
        legend_row.addWidget(self.status_legend)
        legend_row.addStretch()
        self.heatmap = QPushButton("Тепловая карта", objectName="heatToggle")
        self.heatmap.setCheckable(True)
        legend_row.addWidget(self.heatmap)
        outer.addLayout(legend_row)

        self.load_legend = QWidget()
        load_grid = QGridLayout(self.load_legend)
        load_grid.setContentsMargins(0, 0, 0, 0)
        load_grid.setSpacing(5)
        for index, (caption, color) in enumerate(LOAD_BANDS):
            entry = QHBoxLayout()
            dot = label("■")
            dot.setStyleSheet(f"color: {color}; font-size: 18px;")
            entry.addWidget(dot)
            entry.addWidget(label(caption, "muted"))
            entry.addStretch()
            load_grid.addLayout(entry, index // 4, index % 4)
        self.load_legend.hide()
        outer.addWidget(self.load_legend)
        self.scroll = QScrollArea(widgetResizable=True)
        outer.addWidget(self.scroll, 1)
        self.search.textChanged.connect(self.update_search)
        self.results.cellClicked.connect(self.open_result)
        self.results.cellActivated.connect(self.open_result)
        self.heatmap.toggled.connect(self.toggle_heatmap)

    def toggle_heatmap(self, enabled):
        self.status_legend.setVisible(not enabled)
        self.load_legend.setVisible(enabled)
        self.paint_cells()

    def set_data(self, cells, products):
        self.cells = {c["id"]: c for c in cells}
        self.products = products
        if self.selected not in self.cells:
            self.selected = None
        structure = tuple((c["id"], c["address"], c["zone"], c["row"], c["column"]) for c in cells)
        if structure != self.structure:
            self.structure = structure
            self.build_grid()
        self.stats.setText(f"Ячеек: {len(cells)}   ·   Занято: {sum(c['occupied'] for c in cells)}")
        self.update_search()

    def build_grid(self):
        self.buttons = {}
        body = QWidget()
        body.setObjectName("page")
        zones = QVBoxLayout(body)
        zones.setContentsMargins(0, 0, 3, 0)
        groups = defaultdict(list)
        for cell in self.cells.values():
            groups[cell["zone"]].append(cell)
        for zone, cells in sorted(groups.items()):
            panel = QFrame(objectName="panel")
            layout = QVBoxLayout(panel)
            layout.setContentsMargins(12, 9, 12, 12)
            layout.addWidget(label(f"Зона {zone}", "section"))
            grid = QGridLayout()
            grid.setSpacing(5)
            for cell in cells:
                button = QPushButton(objectName="cell")
                button.setCursor(Qt.CursorShape.PointingHandCursor)
                button.clicked.connect(partial(self.select, cell["id"]))
                self.buttons[cell["id"]] = button
                grid.addWidget(button, cell["row"] - 1, cell["column"] - 1)
            layout.addLayout(grid)
            zones.addWidget(panel)
        if not groups:
            zones.addWidget(label("На карте пока нет ячеек.", "muted"))
        zones.addStretch()
        self.scroll.setWidget(body)

    def select(self, cell_id, checked=False):
        if cell_id not in self.cells:
            return
        self.selected = cell_id
        self.paint_cells()
        self.scroll.ensureWidgetVisible(self.buttons[cell_id])
        self.cell_selected.emit(cell_id)

    def update_search(self):
        term = self.search.text().strip().casefold()
        locations = defaultdict(list)
        for c in self.cells.values():
            for s in c["stocks"]:
                locations[s["product_id"]].append((c["id"], c["address"], s["quantity"]))
        matches = []
        if term:
            for p in self.products:
                if term in p["name"].casefold() or term in p["sku"].casefold():
                    for cid, addr, qty in locations[p["id"]] or [(None, "Нет остатка", 0)]:
                        matches.append((p["id"], cid, p["name"], p["sku"], addr, qty))
        if self.matches != matches:
            self.matches = matches
            rows(self.results, [(name, sku, addr, f"{qty} ед.") for _, _, name, sku, addr, qty in matches])
        self.results.setVisible(bool(matches))
        self.hint.setVisible(bool(term))
        self.hint.setText("Выберите строку, чтобы открыть ячейку или разместить товар без остатка."
                          if matches else "Товары по запросу не найдены.")
        self.paint_cells()

    def open_result(self, row, column):
        pid, cid, *_ = self.matches[row]
        if cid is None:
            self.placement_requested.emit(pid)
        else:
            self.select(cid)

    def paint_cells(self):
        found = {m[1] for m in self.matches}
        show_load = self.heatmap.isChecked()
        for cid, button in self.buttons.items():
            c = self.cells[cid]
            total = sum(s["quantity"] for s in c["stocks"])
            amount = f"{total} ед." if c["occupied"] else "пусто"
            status, details, band = amount, amount, -1
            if show_load:
                capacity = c.get("capacity")
                percent, band = load_band(total, capacity)
                status = "н/д" if percent is None else "<1%" if total and not percent else f"{percent}%"
                details = (f"{total} из {capacity} ед. · {status}" if percent is not None
                           else f"{amount} · вместимость не задана")
            button.setText(f"{c['address']}\n{status}")
            button.setToolTip(f"{c['address']} · {details}")
            props = {"occupied": c["occupied"], "found": cid in found, "selected": cid == self.selected,
                     "loadBand": band}
            if any(button.property(k) != v for k, v in props.items()):
                for k, v in props.items():
                    button.setProperty(k, v)
                button.style().unpolish(button)
                button.style().polish(button)
                button.update()
