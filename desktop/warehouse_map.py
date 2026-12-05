from collections import defaultdict
from functools import partial

from PySide6.QtCore import Qt, Signal
from PySide6.QtWidgets import (
    QCheckBox, QFrame, QGridLayout, QHBoxLayout, QLineEdit, QPushButton, QScrollArea,
    QVBoxLayout, QWidget,
)

from ui import label, rows, table
from warehouse_data import cell_order, known_capacity, stock_quantity

CELLS_PER_ROW = 5
LOAD_LEGEND = [
    ("0%", "#edf4ef"),
    ("до 50%", "#c9ead8"),
    ("50–<80%", "#f8e6a8"),
    ("80–100%", "#ffcf9f"),
    ("свыше 100%", "#f6bbba"),
    ("неизвестно", "#e7eaec"),
]


class WarehouseMap(QWidget):
    cell_selected = Signal(object)

    def __init__(self):
        super().__init__()
        self.cells = {}
        self.products = []
        self.selected = None
        self.buttons = {}
        self.found_cells = set()
        self.suggestions = []
        self.search_submitted = False
        self.structure = None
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
        search_controls = QHBoxLayout()
        search_controls.addWidget(self.search, 1)
        self.find = QPushButton("Найти", objectName="primary")
        self.find.setEnabled(False)
        search_controls.addWidget(self.find)
        outer.addLayout(search_controls)
        self.results = table(["Товар", "Артикулов", "Остаток всего"], 0)
        self.results.setMaximumHeight(135)
        self.results.hide()
        outer.addWidget(self.results)
        self.hint = label("", "muted")
        self.hint.setWordWrap(True)
        self.hint.hide()
        outer.addWidget(self.hint)
        self.show_load = QCheckBox("Показать загрузку")
        self.found_hint = label("ячейки с найденными товарами выделены синим", "muted")
        self.found_hint.setWordWrap(True)
        self.found_hint.hide()
        map_controls = QHBoxLayout()
        map_controls.addWidget(self.show_load)
        map_controls.addSpacing(12)
        map_controls.addWidget(self.found_hint, 1)
        map_controls.addStretch()
        outer.addLayout(map_controls)
        self.normal_legend = self.legend([("Занята", "#a8d1b9"), ("Пуста", "#e0e5df")])
        self.load_legend = self.legend(LOAD_LEGEND)
        outer.addWidget(self.normal_legend)
        outer.addWidget(self.load_legend)
        self.load_legend.hide()
        self.scroll = QScrollArea(widgetResizable=True)
        outer.addWidget(self.scroll, 1)
        self.show_load.toggled.connect(self.change_mode)
        self.search.textChanged.connect(self.edit_search)
        self.search.returnPressed.connect(self.find_product)
        self.find.clicked.connect(self.find_product)
        self.results.cellClicked.connect(self.apply_suggestion)
        self.results.cellActivated.connect(self.apply_suggestion)

    def legend(self, entries):
        body = QWidget()
        layout = QHBoxLayout(body)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(6)
        for caption, color in entries:
            swatch = label()
            swatch.setFixedSize(11, 11)
            swatch.setStyleSheet(f"background: {color}; border: 1px solid #87978e; border-radius: 2px;")
            layout.addWidget(swatch)
            layout.addWidget(label(caption, "muted"))
        layout.addStretch()
        return body

    def change_mode(self, enabled):
        self.normal_legend.setVisible(not enabled)
        self.load_legend.setVisible(enabled)
        self.paint_cells()

    def set_data(self, cells, products):
        cells = sorted(cells, key=cell_order)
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
            for column in range(CELLS_PER_ROW):
                grid.setColumnStretch(column, 1)
            for index, cell in enumerate(cells):
                button = QPushButton(objectName="cell")
                button.setCursor(Qt.CursorShape.PointingHandCursor)
                button.clicked.connect(partial(self.select, cell["id"]))
                self.buttons[cell["id"]] = button
                grid.addWidget(button, *divmod(index, CELLS_PER_ROW))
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

    def edit_search(self):
        self.search_submitted = False
        self.results.clearSelection()
        self.update_search()

    def find_product(self):
        if not self.search.text().strip():
            return
        self.search_submitted = True
        self.results.clearSelection()
        self.update_search()
        first_cell = next((cid for cid in self.cells if cid in self.found_cells), None)
        if first_cell is not None:
            self.scroll.ensureWidgetVisible(self.buttons[first_cell])

    def update_search(self):
        term = self.search.text().strip().casefold()
        groups = defaultdict(list)
        if term:
            for product in self.products:
                name = product["name"].casefold()
                if term in name or term in product["sku"].casefold():
                    groups[name].append(product)
        self.found_cells = set()
        suggestions = []
        hint = ""
        if not self.search_submitted:
            totals = defaultdict(int)
            if groups:
                for cell in self.cells.values():
                    for stock in cell["stocks"]:
                        totals[stock["product_id"]] += stock["quantity"]
            for group in groups.values():
                total = sum(totals[product["id"]] for product in group)
                suggestions.append((group[0]["name"], len(group), f"{total} ед."))
        else:
            matches = [product for group in groups.values() for product in group]
            exact_sku = [product for product in matches if term == product["sku"].casefold()]
            products = exact_sku or groups.get(term) or matches
            product_ids = {product["id"] for product in products}
            self.found_cells = {
                cell["id"] for cell in self.cells.values()
                if any(stock["product_id"] in product_ids and stock["quantity"] > 0 for stock in cell["stocks"])
            }
            if not products:
                hint = "Товары по запросу не найдены"
            elif not self.found_cells:
                hint = "Нет остатков по найденным товарам."
        if self.suggestions != suggestions:
            self.suggestions = suggestions
            rows(self.results, suggestions)
        self.find.setEnabled(bool(term))
        self.results.setVisible(bool(suggestions))
        self.hint.setText(hint)
        self.hint.setVisible(bool(hint))
        self.found_hint.setVisible(bool(self.found_cells))
        self.paint_cells()

    def apply_suggestion(self, row, column):
        if 0 <= row < len(self.suggestions):
            self.search.setText(self.suggestions[row][0])

    def paint_cells(self):
        show_load = self.show_load.isChecked()
        for cid, button in self.buttons.items():
            c = self.cells[cid]
            total = stock_quantity(c)
            amount = f"{total} ед." if c["occupied"] else "пусто"
            tooltip = amount
            level = ""
            if show_load:
                capacity = known_capacity(c)
                amount, level = self.load_label(total, capacity)
                load_text = " ".join(amount.splitlines())
                tooltip = f"{total} ед. · {load_text}"
                if capacity is not None:
                    tooltip += f" · вместимость {capacity}"
            button.setText(f"{c['address']}\n{amount}")
            button.setToolTip(f"{c['address']} · {tooltip}")
            props = {"occupied": c["occupied"], "found": cid in self.found_cells,
                     "selected": cid == self.selected, "heat": show_load, "load": level}
            if any(button.property(k) != v for k, v in props.items()):
                for k, v in props.items():
                    button.setProperty(k, v)
                button.style().unpolish(button)
                button.style().polish(button)
                button.update()

    @staticmethod
    def load_label(total, capacity):
        if capacity is None:
            return "Вместимость\nнеизвестна", "unknown"
        percent = total * 100 / capacity
        if total > capacity:
            level = "over"
        elif percent >= 80:
            level = "high"
        elif percent >= 50:
            level = "medium"
        elif total:
            level = "low"
        else:
            level = "empty"
        display = f"{percent:.2f}"
        if (total > capacity and display == "100.00") or (total and display == "0.00"):
            display = f"{percent:.10f}"
        display = display.rstrip("0").rstrip(".").replace(".", ",")
        return f"{display}%" + (" · избыток" if level == "over" else ""), level
