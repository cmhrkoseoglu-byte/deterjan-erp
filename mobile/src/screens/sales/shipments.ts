// Sevkiyat listesi kartları (toplama ve yükleme).
import { listShipments, type ShipmentRow, type ShipmentStatus } from "../../api/sales";
import { formatDate } from "../../format";
import { t } from "../../strings";
import type { OrderCard } from "../production/OrderList";

export function shipmentCard(row: ShipmentRow): OrderCard {
  return {
    id: row.id,
    number: row.number,
    status_display: row.status_display,
    title: `${row.customer_code} · ${row.customer_name}`,
    lines: [
      t.sh.orderLine(row.order_number, formatDate(row.planned_date)),
      ...(row.vehicle_plate ? [t.sh.vehicle(row.vehicle_plate, row.driver_name)] : []),
    ],
  };
}

export function loadShipmentCards(statuses: ShipmentStatus[]) {
  return () => listShipments(statuses).then((page) => page.results.map(shipmentCard));
}
