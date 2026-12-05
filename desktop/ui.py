from PySide6.QtCore import Qt
from PySide6.QtWidgets import (
    QAbstractItemView, QHeaderView, QLabel, QTableWidget, QTableWidgetItem,
)

KINDS = {"placement": "Размещение", "movement": "Перемещение", "picking": "Отбор"}


def label(text="", name=""):
    widget = QLabel(text)
    widget.setTextFormat(Qt.TextFormat.PlainText)
    widget.setObjectName(name)
    return widget


def table(columns, stretch):
    widget = QTableWidget(0, len(columns))
    widget.setHorizontalHeaderLabels(columns)
    widget.verticalHeader().hide()
    widget.verticalHeader().setDefaultSectionSize(32)
    header = widget.horizontalHeader()
    header.setDefaultAlignment(Qt.AlignmentFlag.AlignLeft | Qt.AlignmentFlag.AlignVCenter)
    header.setSectionResizeMode(QHeaderView.ResizeMode.ResizeToContents)
    header.setSectionResizeMode(stretch, QHeaderView.ResizeMode.Stretch)
    widget.setEditTriggers(QAbstractItemView.EditTrigger.NoEditTriggers)
    widget.setSelectionBehavior(QAbstractItemView.SelectionBehavior.SelectRows)
    widget.setSelectionMode(QAbstractItemView.SelectionMode.SingleSelection)
    widget.setAlternatingRowColors(True)
    widget.setShowGrid(False)
    return widget


def rows(widget, records):
    widget.setRowCount(len(records))
    for r, record in enumerate(records):
        for c, value in enumerate(record):
            item = QTableWidgetItem(str(value))
            item.setToolTip(str(value))
            widget.setItem(r, c, item)


def product_label(record, catalog):
    sku = record.get("product_sku") or catalog.get(record["product_id"], {}).get("sku")
    return f"{record['product_name']} · {sku}" if sku else record["product_name"]


def choices(combo, options, prompt):
    """Keep the current ID across polling, including an unfilled draft."""
    desired = [(prompt, None), *options]
    current = [(combo.itemText(i), combo.itemData(i)) for i in range(combo.count())]
    if current == desired:
        return
    old = combo.currentData()
    blocked = combo.blockSignals(True)
    combo.clear()
    for title, key in desired:
        combo.addItem(title, key)
    combo.setCurrentIndex(max(0, combo.findData(old)))
    combo.blockSignals(blocked)


STYLE = """
* { font-family: 'Segoe UI'; font-size: 13px; color: #183431; }
QMainWindow, QWidget#page { background: #f3f5f2; }
QFrame#top { background: #173c38; }
QLabel#brand { background: #ffce75; color: #173c38; font-size: 18px; font-weight: 750;
              padding: 3px 8px; border-radius: 5px; }
QLabel#title { color: white; font-size: 19px; font-weight: 650; }
QLabel#endpoint { color: #d3e2de; }
QLabel#heading { font-size: 24px; font-weight: 670; }
QLabel#section { font-size: 17px; font-weight: 650; }
QLabel#muted { color: #536b65; }
QLabel#notice { color: #79430f; }
QFrame#panel { background: white; border: 1px solid #d5dfda; border-radius: 9px; }
QScrollArea, QTabWidget::pane { border: 0; background: transparent; }
QTabBar::tab { background: #e6ece8; padding: 8px 18px; margin-right: 4px; }
QTabBar::tab:selected { background: #d1e4da; color: #113d35; font-weight: 650; }
QLineEdit, QComboBox { background: white; border: 1px solid #aebfb7; border-radius: 5px;
                       padding: 4px 8px; min-height: 23px; selection-background-color: #266e60; }
QComboBox QAbstractItemView { background: white; selection-background-color: #d4e9df;
                              selection-color: #183431; }
QPushButton { background: #fff; border: 1px solid #b1c2b9; border-radius: 5px;
              padding: 5px 12px; min-height: 20px; }
QPushButton:hover { background: #e6f0eb; }
QPushButton:focus, QComboBox:focus, QLineEdit:focus { border: 2px solid #287768; }
QPushButton#primary { background: #196658; border-color: #196658; color: white; font-weight: 650; }
QPushButton#primary:hover { background: #124e43; }
QPushButton:disabled, QPushButton#primary:disabled { background: #e4e9e6; color: #62726c; }
QPushButton#cell { padding: 2px 6px; min-height: 39px; min-width: 62px; font-weight: 600;
                   background: #f5f6f3; color: #53655d; border: 1px dashed #aebcb1; }
QPushButton#cell[occupied="true"] { background: #d9ede2; color: #174e3c; border: 1px solid #9dbdac; }
QPushButton#cell[selected="true"], QPushButton#cell:focus { border: 2px solid #1a5145; }
QPushButton#cell[heat="true"] { border: 1px solid #aebcb1; }
QPushButton#cell[load="empty"] { background: #edf4ef; color: #244238; }
QPushButton#cell[load="low"] { background: #c9ead8; color: #244238; }
QPushButton#cell[load="medium"] { background: #f8e6a8; color: #513916; }
QPushButton#cell[load="high"] { background: #ffcf9f; color: #582e17; }
QPushButton#cell[load="over"] { background: #f6bbba; color: #6a231f; border-color: #b4645c; }
QPushButton#cell[load="unknown"] { background: #e7eaec; color: #404b55; font-size: 11px; }
QPushButton#cell[heat="true"][selected="true"], QPushButton#cell[heat="true"]:focus {
    border: 2px solid #1a5145;
}
QPushButton#cell[found="true"] { border: 2px solid #1865a8; }
QPushButton#cell[found="true"][selected="true"] { border: 3px dashed #1865a8; }
QPushButton#suggestion { text-align: left; min-height: 34px; padding: 3px 8px; background: #edf6f1; }
QPushButton#suggestion:hover { background: #d9ede2; }
QPushButton#suggestion:disabled { background: #e4e9e6; }
QTableWidget { background: #fff; alternate-background-color: #f4f7f4; border: 1px solid #d4dfd8;
               selection-background-color: #d0e7dc; selection-color: #183431; }
QTableWidget::item { padding: 0 5px; }
QHeaderView::section { border: 0; background: #eaf0eb; padding: 5px 8px;
                       color: #415f53; font-weight: 600; }
QSplitter::handle { background: transparent; width: 10px; }
"""
