import { RETAIL_LOT_TABLES_DDL } from './retail-lot-schema'
import type { Pool, RowDataPacket } from 'mysql2/promise'

/**
 * Additive retail tables and columns (billing, stock, customers, house estimates).
 * Nothing here drops, truncates or rewrites existing data: columns are only added when missing and
 * every table is created with IF NOT EXISTS. Existing contractor tables are never altered.
 */
export const RETAIL_TABLES_DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS product_variants (
    id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    product_id         BIGINT UNSIGNED NOT NULL,
    label              VARCHAR(120)    NOT NULL,
    length_mm          INT UNSIGNED    NULL,
    width_mm           INT UNSIGNED    NULL,
    thickness_mm       INT UNSIGNED    NULL,
    finish             VARCHAR(60)     NULL,
    colour             VARCHAR(60)     NULL,
    image_url          VARCHAR(500)    NULL,
    texture_url        VARCHAR(500)    NULL,
    purchase_price     DECIMAL(12,2)   NOT NULL DEFAULT 0,
    selling_price      DECIMAL(12,2)   NOT NULL DEFAULT 0,
    pricing_unit       VARCHAR(20)     NOT NULL DEFAULT 'piece',
    pieces_per_box     INT UNSIGNED    NULL,
    coverage_per_box   DECIMAL(10,3)   NULL,
    stock_qty          DECIMAL(14,3)   NOT NULL DEFAULT 0,
    min_stock          DECIMAL(14,3)   NOT NULL DEFAULT 0,
    status             ENUM('active','inactive') NOT NULL DEFAULT 'active',
    display_order      INT             NOT NULL DEFAULT 0,
    created_at         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_variants_product (product_id, status, display_order),
    CONSTRAINT fk_variants_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS inventory_movements (
    id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    product_id          BIGINT UNSIGNED NOT NULL,
    variant_id          BIGINT UNSIGNED NULL,
    movement_type       ENUM('purchase_in','sale_out','sale_return','adjustment_in','adjustment_out','cancellation_return') NOT NULL,
    quantity            DECIMAL(14,3)   NOT NULL,
    unit                VARCHAR(20)     NOT NULL,
    reference_type      VARCHAR(30)     NULL,
    reference_id        BIGINT UNSIGNED NULL,
    note                VARCHAR(255)    NULL,
    created_by_admin_id BIGINT UNSIGNED NULL,
    created_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_inventory_product (product_id, created_at),
    KEY idx_inventory_reference (reference_type, reference_id),
    CONSTRAINT fk_inventory_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT fk_inventory_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE SET NULL,
    CONSTRAINT fk_inventory_admin FOREIGN KEY (created_by_admin_id) REFERENCES admins (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS customers (
    id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    name                VARCHAR(120)    NOT NULL,
    mobile              VARCHAR(20)     NULL,
    address             VARCHAR(255)    NULL,
    photo_url           VARCHAR(500)    NULL,
    notes               VARCHAR(500)    NULL,
    status              ENUM('active','inactive') NOT NULL DEFAULT 'active',
    created_by_admin_id BIGINT UNSIGNED NULL,
    created_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_customers_name (name),
    KEY idx_customers_mobile (mobile),
    CONSTRAINT fk_customers_admin FOREIGN KEY (created_by_admin_id) REFERENCES admins (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS house_projects (
    id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    project_number      VARCHAR(30)     NOT NULL,
    title               VARCHAR(150)    NOT NULL,
    customer_id         BIGINT UNSIGNED NULL,
    customer_name       VARCHAR(120)    NULL,
    customer_mobile     VARCHAR(20)     NULL,
    site_location       VARCHAR(255)    NULL,
    house_length_ft     DECIMAL(8,2)    NULL,
    house_width_ft      DECIMAL(8,2)    NULL,
    floors              TINYINT UNSIGNED NOT NULL DEFAULT 1,
    wastage_pct         DECIMAL(5,2)    NOT NULL DEFAULT 8,
    spaces_json         LONGTEXT        NULL,
    result_json         LONGTEXT        NULL,
    total_amount        DECIMAL(14,2)   NOT NULL DEFAULT 0,
    status              ENUM('draft','quotation','converted','archived') NOT NULL DEFAULT 'draft',
    converted_invoice_id BIGINT UNSIGNED NULL,
    created_by_admin_id BIGINT UNSIGNED NULL,
    created_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_house_project_number (project_number),
    KEY idx_house_projects_customer (customer_id, created_at),
    CONSTRAINT fk_house_projects_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
    CONSTRAINT fk_house_projects_admin FOREIGN KEY (created_by_admin_id) REFERENCES admins (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS invoices (
    id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    invoice_number      VARCHAR(40)     NOT NULL,
    customer_id         BIGINT UNSIGNED NULL,
    customer_name       VARCHAR(120)    NULL,
    customer_mobile     VARCHAR(20)     NULL,
    status              ENUM('final','cancelled') NOT NULL DEFAULT 'final',
    subtotal            DECIMAL(14,2)   NOT NULL DEFAULT 0,
    discount_type       ENUM('amount','percent') NULL,
    discount_value      DECIMAL(12,2)   NOT NULL DEFAULT 0,
    discount_amount     DECIMAL(14,2)   NOT NULL DEFAULT 0,
    tax_amount          DECIMAL(14,2)   NOT NULL DEFAULT 0,
    total_amount        DECIMAL(14,2)   NOT NULL DEFAULT 0,
    received_amount     DECIMAL(14,2)   NOT NULL DEFAULT 0,
    balance_amount      DECIMAL(14,2)   NOT NULL DEFAULT 0,
    payment_status      ENUM('paid','partial','credit') NOT NULL DEFAULT 'credit',
    payment_method      VARCHAR(20)     NULL,
    notes               VARCHAR(500)    NULL,
    source              ENUM('billing','quotation','direct') NOT NULL DEFAULT 'billing',
    source_project_id   BIGINT UNSIGNED NULL,
    idempotency_key     VARCHAR(80)     NOT NULL,
    created_by_admin_id BIGINT UNSIGNED NULL,
    created_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finalized_at        DATETIME        NULL,
    cancelled_at        DATETIME        NULL,
    cancel_reason       VARCHAR(255)    NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_invoices_number (invoice_number),
    UNIQUE KEY uq_invoices_idempotency (idempotency_key),
    KEY idx_invoices_customer (customer_id, created_at),
    KEY idx_invoices_created (created_at),
    KEY idx_invoices_status (status, created_at),
    CONSTRAINT fk_invoices_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
    CONSTRAINT fk_invoices_admin FOREIGN KEY (created_by_admin_id) REFERENCES admins (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS invoice_items (
    id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    invoice_id      BIGINT UNSIGNED NOT NULL,
    product_id      BIGINT UNSIGNED NULL,
    variant_id      BIGINT UNSIGNED NULL,
    product_name    VARCHAR(150)    NOT NULL,
    brand           VARCHAR(80)     NULL,
    category_name   VARCHAR(80)     NULL,
    size_label      VARCHAR(120)    NULL,
    quantity        DECIMAL(14,3)   NOT NULL,
    unit            VARCHAR(20)     NOT NULL,
    pricing_qty     DECIMAL(14,3)   NOT NULL,
    pricing_unit    VARCHAR(20)     NOT NULL,
    rate            DECIMAL(12,2)   NOT NULL,
    cost_rate       DECIMAL(12,2)   NULL,
    pieces          DECIMAL(14,3)   NULL,
    coverage_sqft   DECIMAL(14,3)   NULL,
    tax_rate        DECIMAL(5,2)    NOT NULL DEFAULT 0,
    line_amount     DECIMAL(14,2)   NOT NULL,
    stock_qty       DECIMAL(14,3)   NOT NULL DEFAULT 0,
    stock_unit      VARCHAR(20)     NOT NULL,
    PRIMARY KEY (id),
    KEY idx_invoice_items_invoice (invoice_id),
    KEY idx_invoice_items_product (product_id),
    CONSTRAINT fk_invoice_items_invoice FOREIGN KEY (invoice_id) REFERENCES invoices (id) ON DELETE CASCADE,
    CONSTRAINT fk_invoice_items_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL,
    CONSTRAINT fk_invoice_items_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS invoice_payments (
    id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    invoice_id          BIGINT UNSIGNED NULL,
    customer_id         BIGINT UNSIGNED NULL,
    amount              DECIMAL(14,2)   NOT NULL,
    method              VARCHAR(20)     NOT NULL DEFAULT 'cash',
    note                VARCHAR(255)    NULL,
    paid_on             DATE            NOT NULL,
    created_by_admin_id BIGINT UNSIGNED NULL,
    created_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_payments_invoice (invoice_id),
    KEY idx_payments_customer (customer_id, paid_on),
    KEY idx_payments_date (paid_on),
    CONSTRAINT fk_payments_invoice FOREIGN KEY (invoice_id) REFERENCES invoices (id) ON DELETE SET NULL,
    CONSTRAINT fk_payments_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
    CONSTRAINT fk_payments_admin FOREIGN KEY (created_by_admin_id) REFERENCES admins (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS retail_settings (
    setting_key   VARCHAR(60) NOT NULL,
    setting_value TEXT        NULL,
    updated_at    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (setting_key)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS product_images (
    id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    product_id    BIGINT UNSIGNED NOT NULL,
    image_url     VARCHAR(500)    NOT NULL,
    display_order INT             NOT NULL DEFAULT 0,
    created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_product_images (product_id, display_order),
    CONSTRAINT fk_product_images_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS bill_drafts (
    id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    draft_key           VARCHAR(80)     NOT NULL,
    customer_id         BIGINT UNSIGNED NULL,
    customer_name       VARCHAR(120)    NULL,
    payload_json        LONGTEXT        NOT NULL,
    item_count          INT UNSIGNED    NOT NULL DEFAULT 0,
    created_by_admin_id BIGINT UNSIGNED NULL,
    updated_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_bill_drafts_key (draft_key),
    CONSTRAINT fk_bill_drafts_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
    CONSTRAINT fk_bill_drafts_admin FOREIGN KEY (created_by_admin_id) REFERENCES admins (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS invoice_returns (
    id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    credit_note_number  VARCHAR(40)     NOT NULL,
    invoice_id          BIGINT UNSIGNED NOT NULL,
    total_amount        DECIMAL(14,2)   NOT NULL,
    credit_amount       DECIMAL(14,2)   NOT NULL DEFAULT 0,
    refund_amount       DECIMAL(14,2)   NOT NULL DEFAULT 0,
    refund_method       VARCHAR(20)     NULL,
    reason              VARCHAR(255)    NOT NULL,
    idempotency_key     VARCHAR(80)     NOT NULL,
    created_by_admin_id BIGINT UNSIGNED NULL,
    created_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_returns_number (credit_note_number),
    UNIQUE KEY uq_returns_idempotency (idempotency_key),
    KEY idx_returns_invoice (invoice_id),
    KEY idx_returns_created (created_at),
    CONSTRAINT fk_returns_invoice FOREIGN KEY (invoice_id) REFERENCES invoices (id) ON DELETE CASCADE,
    CONSTRAINT fk_returns_admin FOREIGN KEY (created_by_admin_id) REFERENCES admins (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS invoice_return_items (
    id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    return_id       BIGINT UNSIGNED NOT NULL,
    invoice_item_id BIGINT UNSIGNED NOT NULL,
    pricing_qty     DECIMAL(14,3)   NOT NULL,
    amount          DECIMAL(14,2)   NOT NULL,
    PRIMARY KEY (id),
    KEY idx_return_items_return (return_id),
    KEY idx_return_items_item (invoice_item_id),
    CONSTRAINT fk_return_items_return FOREIGN KEY (return_id) REFERENCES invoice_returns (id) ON DELETE CASCADE,
    CONSTRAINT fk_return_items_item FOREIGN KEY (invoice_item_id) REFERENCES invoice_items (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS retail_suppliers (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL, mobile VARCHAR(20) NULL, address VARCHAR(255) NULL, gstin VARCHAR(30) NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS retail_purchases (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, supplier_id BIGINT UNSIGNED NOT NULL, supplier_invoice VARCHAR(100) NULL,
 total_amount DECIMAL(14,2) NOT NULL, transport DECIMAL(14,2) NOT NULL DEFAULT 0, loading_cost DECIMAL(14,2) NOT NULL DEFAULT 0,
 tax_amount DECIMAL(14,2) NOT NULL DEFAULT 0, received_on DATE NOT NULL, idempotency_key VARCHAR(80) NOT NULL UNIQUE,
 created_by_admin_id BIGINT UNSIGNED NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY idx_purchase_supplier (supplier_id, received_on),
 CONSTRAINT fk_retail_purchase_supplier FOREIGN KEY (supplier_id) REFERENCES retail_suppliers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS retail_purchase_items (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, purchase_id BIGINT UNSIGNED NOT NULL, product_id BIGINT UNSIGNED NOT NULL, variant_id BIGINT UNSIGNED NULL,
 product_name VARCHAR(200) NOT NULL, unit VARCHAR(20) NOT NULL, quantity DECIMAL(14,3) NOT NULL, damaged_qty DECIMAL(14,3) NOT NULL,
 rate DECIMAL(14,2) NOT NULL, batch_label VARCHAR(80) NULL,
 KEY idx_retail_purchase_item_product(product_id,variant_id),
 CONSTRAINT fk_retail_purchase_item_purchase FOREIGN KEY(purchase_id) REFERENCES retail_purchases(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS retail_supplier_payments (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, supplier_id BIGINT UNSIGNED NOT NULL, purchase_id BIGINT UNSIGNED NULL,
 amount DECIMAL(14,2) NOT NULL, method VARCHAR(20) NOT NULL, paid_on DATE NOT NULL, note VARCHAR(255) NULL, idempotency_key VARCHAR(80) NOT NULL UNIQUE,
 created_by_admin_id BIGINT UNSIGNED NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY idx_supplier_payment_date(paid_on), KEY idx_supplier_payment_supplier(supplier_id),
 CONSTRAINT fk_retail_payment_supplier FOREIGN KEY(supplier_id) REFERENCES retail_suppliers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS retail_expenses (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, category VARCHAR(60) NOT NULL, amount DECIMAL(14,2) NOT NULL, method VARCHAR(20) NOT NULL,
 spent_on DATE NOT NULL, note VARCHAR(255) NULL, idempotency_key VARCHAR(80) NOT NULL UNIQUE,
 created_by_admin_id BIGINT UNSIGNED NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, KEY idx_retail_expense_date(spent_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS retail_cash_days (
 shop_date DATE PRIMARY KEY, opening_amount DECIMAL(14,2) NOT NULL, expected_closing DECIMAL(14,2) NULL, counted_closing DECIMAL(14,2) NULL,
 opened_by BIGINT UNSIGNED NOT NULL, closed_by BIGINT UNSIGNED NULL, closed_at DATETIME NULL, note VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
]

// Columns on the retail tables themselves, for databases that already ran an earlier build of this module.
const RETAIL_COLUMNS: { table: string; column: string; ddl: string }[] = [
  { table: 'products', column: 'size_width_ft', ddl: 'ALTER TABLE products ADD COLUMN size_width_ft DECIMAL(10,4) NULL' },
  { table: 'products', column: 'size_height_ft', ddl: 'ALTER TABLE products ADD COLUMN size_height_ft DECIMAL(10,4) NULL' },
  { table: 'products', column: 'area_rate_sqft', ddl: 'ALTER TABLE products ADD COLUMN area_rate_sqft DECIMAL(12,2) NULL' },
  { table: 'product_variants', column: 'size_width_ft', ddl: 'ALTER TABLE product_variants ADD COLUMN size_width_ft DECIMAL(10,4) NULL' },
  { table: 'product_variants', column: 'size_height_ft', ddl: 'ALTER TABLE product_variants ADD COLUMN size_height_ft DECIMAL(10,4) NULL' },
  { table: 'product_variants', column: 'area_rate_sqft', ddl: 'ALTER TABLE product_variants ADD COLUMN area_rate_sqft DECIMAL(12,2) NULL' },
  { table: 'invoices', column: 'loading_charge', ddl: 'ALTER TABLE invoices ADD COLUMN loading_charge DECIMAL(14,2) NOT NULL DEFAULT 0' },
  { table: 'invoices', column: 'unloading_charge', ddl: 'ALTER TABLE invoices ADD COLUMN unloading_charge DECIMAL(14,2) NOT NULL DEFAULT 0' },
  { table: 'invoices', column: 'transport_charge', ddl: 'ALTER TABLE invoices ADD COLUMN transport_charge DECIMAL(14,2) NOT NULL DEFAULT 0' },
  { table: 'invoice_items', column: 'area_rate_sqft', ddl: 'ALTER TABLE invoice_items ADD COLUMN area_rate_sqft DECIMAL(14,6) NULL' },
  { table: 'admins', column: 'retail_access', ddl: "ALTER TABLE admins ADD COLUMN retail_access VARCHAR(20) NOT NULL DEFAULT 'full'" },
  { table:'house_projects', column:'revision_root_id', ddl:'ALTER TABLE house_projects ADD COLUMN revision_root_id BIGINT UNSIGNED NULL' },
  { table:'house_projects', column:'revision_no', ddl:'ALTER TABLE house_projects ADD COLUMN revision_no INT UNSIGNED NOT NULL DEFAULT 1, ADD UNIQUE KEY uq_house_revision (revision_root_id, revision_no)' },
  { table:'house_projects', column:'issued_at', ddl:'ALTER TABLE house_projects ADD COLUMN issued_at DATETIME NULL' },
  { table:'house_projects', column:'quote_shop_json', ddl:'ALTER TABLE house_projects ADD COLUMN quote_shop_json TEXT NULL' },
  { table: 'house_projects', column: 'config_json', ddl: 'ALTER TABLE house_projects ADD COLUMN config_json TEXT NULL AFTER wastage_pct' },
  { table: 'invoices', column: 'returned_amount', ddl: 'ALTER TABLE invoices ADD COLUMN returned_amount DECIMAL(14,2) NOT NULL DEFAULT 0 AFTER balance_amount' },
  { table: 'invoice_payments', column: 'payment_kind', ddl: "ALTER TABLE invoice_payments ADD COLUMN payment_kind VARCHAR(20) NOT NULL DEFAULT 'invoice'" },
  { table: 'invoice_payments', column: 'idempotency_key', ddl: 'ALTER TABLE invoice_payments ADD COLUMN idempotency_key VARCHAR(80) NULL, ADD UNIQUE KEY uq_payments_idempotency (idempotency_key)' },
  { table: 'inventory_movements', column: 'idempotency_key', ddl: 'ALTER TABLE inventory_movements ADD COLUMN idempotency_key VARCHAR(80) NULL, ADD UNIQUE KEY uq_movements_idempotency (idempotency_key)' },
]

// Additive columns on the existing catalogue tables (all have defaults, so existing rows stay valid).
const ADDITIVE_COLUMNS: { table: string; column: string; ddl: string }[] = [
  { table: 'product_categories', column: 'hindi_name', ddl: "ALTER TABLE product_categories ADD COLUMN hindi_name VARCHAR(80) NULL AFTER name" },
  { table: 'products', column: 'hindi_name', ddl: "ALTER TABLE products ADD COLUMN hindi_name VARCHAR(150) NULL AFTER name" },
  { table: 'products', column: 'aliases', ddl: "ALTER TABLE products ADD COLUMN aliases VARCHAR(500) NULL AFTER hindi_name" },
  { table: 'products', column: 'subcategory', ddl: "ALTER TABLE products ADD COLUMN subcategory VARCHAR(80) NULL AFTER category_id" },
  { table: 'products', column: 'material', ddl: "ALTER TABLE products ADD COLUMN material VARCHAR(60) NULL AFTER subcategory" },
  { table: 'products', column: 'colour', ddl: "ALTER TABLE products ADD COLUMN colour VARCHAR(60) NULL AFTER material" },
  { table: 'products', column: 'finish', ddl: "ALTER TABLE products ADD COLUMN finish VARCHAR(60) NULL AFTER colour" },
  { table: 'products', column: 'thickness_mm', ddl: "ALTER TABLE products ADD COLUMN thickness_mm INT UNSIGNED NULL AFTER tile_height_mm" },
  { table: 'products', column: 'purchase_price', ddl: "ALTER TABLE products ADD COLUMN purchase_price DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER thickness_mm" },
  { table: 'products', column: 'selling_price', ddl: "ALTER TABLE products ADD COLUMN selling_price DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER purchase_price" },
  { table: 'products', column: 'pricing_unit', ddl: "ALTER TABLE products ADD COLUMN pricing_unit VARCHAR(20) NOT NULL DEFAULT 'piece' AFTER selling_price" },
  { table: 'products', column: 'pieces_per_box', ddl: "ALTER TABLE products ADD COLUMN pieces_per_box INT UNSIGNED NULL AFTER pricing_unit" },
  { table: 'products', column: 'coverage_per_box', ddl: "ALTER TABLE products ADD COLUMN coverage_per_box DECIMAL(10,3) NULL AFTER pieces_per_box" },
  { table: 'products', column: 'stock_qty', ddl: "ALTER TABLE products ADD COLUMN stock_qty DECIMAL(14,3) NOT NULL DEFAULT 0 AFTER coverage_per_box" },
  { table: 'products', column: 'min_stock', ddl: "ALTER TABLE products ADD COLUMN min_stock DECIMAL(14,3) NOT NULL DEFAULT 0 AFTER stock_qty" },
  { table: 'products', column: 'tax_rate', ddl: "ALTER TABLE products ADD COLUMN tax_rate DECIMAL(5,2) NOT NULL DEFAULT 0 AFTER min_stock" },
]

async function hasColumn(pool: Pool, table: string, column: string): Promise<boolean> {
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ? LIMIT 1',
    [table, column],
  )
  return rows.length > 0
}

async function addMissingColumns(pool: Pool, columns: typeof ADDITIVE_COLUMNS) {
  for (const { table, column, ddl } of columns) {
    if (await hasColumn(pool, table, column)) continue
    try {
      await pool.query(ddl)
    } catch (error) {
      // Two server processes can start together; the other one has just added this column.
      if ((error as { code?: string }).code !== 'ER_DUP_FIELDNAME') throw error
    }
  }
}

export async function runRetailMigrations(pool: Pool) {
  await addMissingColumns(pool, ADDITIVE_COLUMNS)
  for (const ddl of [...RETAIL_TABLES_DDL, ...RETAIL_LOT_TABLES_DDL]) {
    await pool.query(ddl)
  }
  await addMissingColumns(pool, RETAIL_COLUMNS)
}
