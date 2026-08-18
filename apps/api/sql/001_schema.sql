CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $$ BEGIN CREATE TYPE receipt_status AS ENUM ('DRAFT','COMPLETED','CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE SEQUENCE IF NOT EXISTS receipt_number_seq;

CREATE TABLE IF NOT EXISTS units (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code varchar(20) NOT NULL UNIQUE, name varchar(100) NOT NULL,
 active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS warehouses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code varchar(30) NOT NULL UNIQUE, name varchar(150) NOT NULL, address text,
 active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS products (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sku varchar(50) NOT NULL UNIQUE, name varchar(200) NOT NULL, brand varchar(100), specification text,
 unit_id uuid NOT NULL REFERENCES units(id), active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS receipts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), receipt_no varchar(30) NOT NULL UNIQUE, receipt_date date NOT NULL,
 organization varchar(150), department varchar(150), debit_account varchar(30), credit_account varchar(30), deliverer_name varchar(150),
 invoice_number varchar(80), invoice_date date, invoice_issuer varchar(200), reason text NOT NULL, warehouse_id uuid NOT NULL REFERENCES warehouses(id),
 location text, status receipt_status NOT NULL DEFAULT 'DRAFT', total_amount numeric(18,2) NOT NULL DEFAULT 0, amount_in_words text NOT NULL DEFAULT '',
 completed_at timestamptz, cancelled_at timestamptz, deleted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS receipt_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), receipt_id uuid NOT NULL REFERENCES receipts(id) ON DELETE CASCADE, line_no integer NOT NULL,
 product_id uuid NOT NULL REFERENCES products(id), sku_snapshot varchar(50) NOT NULL, name_snapshot varchar(200) NOT NULL, unit_snapshot varchar(100) NOT NULL,
 document_qty numeric(18,3) NOT NULL CHECK(document_qty >= 0), actual_qty numeric(18,3) NOT NULL CHECK(actual_qty > 0), unit_price numeric(18,2) NOT NULL CHECK(unit_price >= 0),
 line_total numeric(18,2) GENERATED ALWAYS AS (round(actual_qty * unit_price, 2)) STORED,
 UNIQUE(receipt_id,line_no), UNIQUE(receipt_id,product_id)
);
CREATE TABLE IF NOT EXISTS inventory_balances (
 warehouse_id uuid NOT NULL REFERENCES warehouses(id), product_id uuid NOT NULL REFERENCES products(id), quantity numeric(18,3) NOT NULL DEFAULT 0 CHECK(quantity >= 0), updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(warehouse_id,product_id)
);
CREATE TABLE IF NOT EXISTS inventory_movements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), receipt_id uuid NOT NULL REFERENCES receipts(id), receipt_item_id uuid NOT NULL REFERENCES receipt_items(id),
 warehouse_id uuid NOT NULL REFERENCES warehouses(id), product_id uuid NOT NULL REFERENCES products(id), movement_type varchar(20) NOT NULL CHECK(movement_type IN ('RECEIPT','REVERSAL')),
 quantity_delta numeric(18,3) NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(receipt_item_id,movement_type)
);
CREATE INDEX IF NOT EXISTS idx_receipts_search ON receipts(status,receipt_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_movements_product ON inventory_movements(warehouse_id,product_id,created_at DESC);

INSERT INTO units(code,name) VALUES ('CAI','Cái'),('KG','Kilogram'),('THUNG','Thùng') ON CONFLICT(code) DO NOTHING;
INSERT INTO warehouses(code,name,address) VALUES ('KHO-01','Kho trung tâm','Hồ Chí Minh') ON CONFLICT(code) DO NOTHING;
INSERT INTO products(sku,name,brand,specification,unit_id)
SELECT 'SP-001','Sản phẩm mẫu','VIMES','Quy cách tiêu chuẩn',id FROM units WHERE code='CAI' ON CONFLICT(sku) DO NOTHING;
