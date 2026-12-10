// Dolum emri listesi kartları.
import { listFillingOrders, type FillingOrderRow, type FillingStatus } from "../../api/filling";
import { formatDate, formatQuantity } from "../../format";
import { t } from "../../strings";
import type { OrderCard } from "../production/OrderList";

export function fillingCard(order: FillingOrderRow): OrderCard {
  return {
    id: order.id,
    number: order.number,
    status_display: order.status_display,
    title: `${order.finished_product_code} · ${order.finished_product_name}`,
    lines: [
      t.fl.orderLine(String(order.planned_units), formatDate(order.planned_date)),
      t.fl.fill(formatQuantity(order.fill_quantity), order.fill_unit_code, order.bulk_product_code),
      ...(order.filling_line_code ? [t.fl.line(order.filling_line_code)] : []),
    ],
  };
}

export function loadFillingOrders(statuses: FillingStatus[]) {
  return () => listFillingOrders(statuses).then((page) => page.results.map(fillingCard));
}
