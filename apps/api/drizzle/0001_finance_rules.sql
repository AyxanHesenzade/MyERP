-- Əməliyyatın entry qaydaları. DEFERRED: yoxlama COMMIT anında, bütün entry-lər yazılandan sonra olur.
CREATE FUNCTION finance.check_transaction() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  tx_id uuid;
  tx finance.transactions%ROWTYPE;
  n int; pos int; neg int; accs int; curs int; cats int; total numeric; cur text; debt_cur text;
BEGIN
  IF TG_TABLE_NAME = 'transactions' THEN
    tx_id := NEW.id;
  ELSIF TG_OP = 'DELETE' THEN
    tx_id := OLD.transaction_id;
  ELSE
    tx_id := NEW.transaction_id;
  END IF;

  SELECT * INTO tx FROM finance.transactions WHERE id = tx_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT count(*), count(*) FILTER (WHERE e.amount > 0), count(*) FILTER (WHERE e.amount < 0),
         count(DISTINCT e.account_id), count(DISTINCT a.currency), count(e.category_id), sum(e.amount), min(a.currency)
    INTO n, pos, neg, accs, curs, cats, total, cur
    FROM finance.transaction_entries e JOIN finance.accounts a ON a.id = e.account_id
   WHERE e.transaction_id = tx_id;

  IF n = 0 THEN
    RAISE EXCEPTION 'transaction %: entry yoxdur', tx_id USING ERRCODE = 'check_violation';
  END IF;

  IF NOT (CASE tx.kind
    WHEN 'income' THEN neg = 0
    WHEN 'expense' THEN pos = 0
    WHEN 'transfer' THEN n = 2 AND pos = 1 AND neg = 1 AND accs = 2 AND (curs = 2 OR total = 0)
    WHEN 'debt_in' THEN n = 1 AND pos = 1
    WHEN 'debt_out' THEN n = 1 AND neg = 1
    ELSE n = 1
  END) THEN
    RAISE EXCEPTION 'transaction %: % üçün entry-lər səhvdir', tx_id, tx.kind USING ERRCODE = 'check_violation';
  END IF;

  IF cats > 0 AND tx.kind NOT IN ('income', 'expense') THEN
    RAISE EXCEPTION 'transaction %: % kateqoriya qəbul etmir', tx_id, tx.kind USING ERRCODE = 'check_violation';
  END IF;

  IF tx.debt_id IS NOT NULL THEN
    SELECT d.currency INTO debt_cur FROM finance.debts d WHERE d.id = tx.debt_id;
    IF curs <> 1 OR cur <> debt_cur THEN
      RAISE EXCEPTION 'transaction %: borcun və hesabın valyutası fərqlidir', tx_id USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF tx.kind = 'opening' AND tx.voided_at IS NULL AND EXISTS (
    SELECT 1 FROM finance.transaction_entries mine
      JOIN finance.transaction_entries other ON other.account_id = mine.account_id AND other.transaction_id <> tx_id
      JOIN finance.transactions t ON t.id = other.transaction_id
     WHERE mine.transaction_id = tx_id AND t.kind = 'opening' AND t.voided_at IS NULL
  ) THEN
    RAISE EXCEPTION 'transaction %: hesabın ilk qalığı artıq var', tx_id USING ERRCODE = 'check_violation';
  END IF;

  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER transactions_rules AFTER INSERT OR UPDATE ON finance.transactions
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION finance.check_transaction();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER entries_rules AFTER INSERT OR UPDATE OR DELETE ON finance.transaction_entries
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION finance.check_transaction();
--> statement-breakpoint
CREATE VIEW finance.v_account_balances AS
SELECT a.company_id, a.id AS account_id, a.currency,
       coalesce(sum(e.amount) FILTER (WHERE t.voided_at IS NULL), 0)::numeric(14,2) AS balance
  FROM finance.accounts a
  LEFT JOIN finance.transaction_entries e ON e.account_id = a.id
  LEFT JOIN finance.transactions t ON t.id = e.transaction_id
 GROUP BY a.id;
--> statement-breakpoint
CREATE VIEW finance.v_debt_status AS
WITH paid AS (
  SELECT d.id, coalesce(sum(abs(e.amount)) FILTER (
           WHERE t.voided_at IS NULL
             AND ((d.direction = 'payable' AND e.amount < 0) OR (d.direction = 'receivable' AND e.amount > 0))
         ), 0) AS amount
    FROM finance.debts d
    LEFT JOIN finance.transactions t ON t.debt_id = d.id
    LEFT JOIN finance.transaction_entries e ON e.transaction_id = t.id
   GROUP BY d.id
)
SELECT d.company_id, d.id AS debt_id, d.currency, d.principal,
       p.amount::numeric(14,2) AS paid,
       (d.principal - p.amount)::numeric(14,2) AS remaining,
       CASE
         WHEN d.written_off_at IS NOT NULL THEN 'written_off'
         WHEN d.principal <= p.amount THEN 'closed'
         WHEN d.due_on < (now() AT TIME ZONE c.timezone)::date THEN 'overdue'
         ELSE 'open'
       END AS status
  FROM finance.debts d
  JOIN paid p ON p.id = d.id
  JOIN core.companies c ON c.id = d.company_id;
--> statement-breakpoint
CREATE VIEW finance.v_monthly_totals AS
SELECT t.company_id, date_trunc('month', t.occurred_at AT TIME ZONE c.timezone)::date AS month,
       t.kind, e.category_id, a.currency, sum(e.amount)::numeric(14,2) AS total
  FROM finance.transactions t
  JOIN finance.transaction_entries e ON e.transaction_id = t.id
  JOIN finance.accounts a ON a.id = e.account_id
  JOIN core.companies c ON c.id = t.company_id
 WHERE t.voided_at IS NULL AND t.kind IN ('income', 'expense')
 GROUP BY 1, 2, 3, 4, 5;
