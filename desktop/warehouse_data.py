def cell_order(cell):
    return cell["zone"], cell["row"], cell["column"], cell["id"]


def stock_quantity(cell):
    return sum(stock["quantity"] for stock in cell["stocks"])


def known_capacity(cell):
    capacity = cell.get("capacity")
    return capacity if capacity and capacity > 0 else None


def placement_options(cells, product_id, quantity):
    options = []
    for cell in cells:
        capacity = known_capacity(cell)
        if capacity is None:
            continue
        free = capacity - stock_quantity(cell)
        if free < quantity:
            continue
        same_product = any(stock["product_id"] == product_id and stock["quantity"] > 0
                           for stock in cell["stocks"])
        options.append((cell, same_product, free, free - quantity))
    options.sort(key=lambda option: (not option[1], option[3], cell_order(option[0])))
    return options[:3]
