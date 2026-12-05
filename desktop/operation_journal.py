from datetime import datetime

from PySide6.QtCore import Qt
from PySide6.QtGui import QColor, QIcon, QPainter, QPixmap

from ui import KINDS, product_label, rows

TASK_COLUMN = 6
STATUS_COLUMN = 7


def status_icon(color):
    pixmap = QPixmap(12, 12)
    pixmap.fill(Qt.GlobalColor.transparent)
    with QPainter(pixmap) as painter:
        painter.setRenderHint(QPainter.RenderHint.Antialiasing)
        painter.setPen(Qt.PenStyle.NoPen)
        painter.setBrush(QColor(color))
        painter.drawEllipse(1, 1, 10, 10)
    icon = QIcon(pixmap)
    icon.addPixmap(pixmap, QIcon.Mode.Selected)
    return icon


def journal_records(tasks, operations, catalog):
    tasks_by_id = {task["id"]: task for task in tasks}
    operations_by_task = {operation["task_id"]: operation for operation in operations}
    records = []
    for task_id in sorted(tasks_by_id.keys() | operations_by_task.keys(), reverse=True):
        task = tasks_by_id.get(task_id)
        operation = operations_by_task.get(task_id)
        # A confirmation can land between the two GET requests.
        completed = operation is not None or task["status"] == "completed"
        entry = operation if operation is not None else task
        stamp = entry.get("completed_at") or entry["created_at"]
        when = datetime.fromisoformat(stamp.replace("Z", "+00:00")).astimezone()
        if operation is not None:
            quantity = operation["quantity"]
        else:
            quantity = task["actual_quantity"] if completed else task["planned_quantity"]
        values = (
            when.strftime("%d.%m.%Y %H:%M:%S"), KINDS.get(entry["type"], entry["type"]),
            product_label(entry, catalog), entry["source_address"] or "—", entry["target_address"] or "—",
            f"{quantity} ед.", f"№ {task_id}", "выполнено" if completed else "в работе",
        )
        records.append((task_id, completed, values))
    return records


def update_journal(table, caption, icons, tasks, operations, catalog):
    records = journal_records(tasks, operations, catalog)
    current = table.item(table.currentRow(), TASK_COLUMN)
    selected = current.data(Qt.ItemDataRole.UserRole) if current and current.isSelected() else None
    scroll = table.verticalScrollBar()
    position = scroll.value()
    rows(table, [values for _, _, values in records])
    for row, (task_id, completed, _) in enumerate(records):
        table.item(row, TASK_COLUMN).setData(Qt.ItemDataRole.UserRole, task_id)
        table.item(row, STATUS_COLUMN).setIcon(icons[completed])
        if task_id == selected:
            table.selectRow(row)
    scroll.setValue(position)
    done = sum(completed for _, completed, _ in records)
    caption.setText(f"В работе: {len(records) - done}   ·   Выполнено: {done}"
                    if records else "Заданий и операций пока нет.")
