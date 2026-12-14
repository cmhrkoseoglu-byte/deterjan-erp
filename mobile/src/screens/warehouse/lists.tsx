// Mal kabul ve sayım taslak listeleri.
import { can } from "../../access";
import type { CurrentUser } from "../../api/types";
import {
  listCounts,
  listDraftCounts,
  listDraftReceipts,
  listReceipts,
  type GoodsReceipt,
  type StockCount,
} from "../../api/warehouse";
import { t } from "../../strings";
import { DraftList, type DraftRow } from "./DraftList";

const receiptRow = (doc: GoodsReceipt): DraftRow => ({
  id: doc.id,
  number: doc.number,
  title: doc.supplier_name,
  date: doc.receipt_date,
  lineCount: doc.line_count,
  status: t.st.docStatus[doc.status] ?? doc.status_display,
});

const countRow = (doc: StockCount): DraftRow => ({
  id: doc.id,
  number: doc.number,
  title: doc.note,
  date: doc.adjustment_date,
  lineCount: doc.line_count,
  status: t.st.docStatus[doc.status] ?? doc.status_display,
});

interface ListProps {
  user: CurrentUser;
  onOpen: (id: number | null) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}

export function ReceiptsScreen({ user, ...props }: ListProps) {
  return (
    <DraftList<GoodsReceipt>
      {...props}
      title={t.wh.receipts}
      subtitle={t.wh.receiptsHint}
      newLabel={t.wh.newReceipt}
      load={listDraftReceipts}
      loadAll={listReceipts}
      toRow={receiptRow}
      canCreate={can(user, "inventory.receipts", "change")}
      testID="receipts"
    />
  );
}

export function CountsScreen({ user, ...props }: ListProps) {
  return (
    <DraftList<StockCount>
      {...props}
      title={t.wh.counts}
      subtitle={t.wh.countsHint}
      newLabel={t.wh.newCount}
      load={listDraftCounts}
      loadAll={listCounts}
      toRow={countRow}
      canCreate={can(user, "inventory.adjustments", "change")}
      testID="counts"
    />
  );
}
