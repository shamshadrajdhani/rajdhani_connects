
/** Additive tables. Lot quantities are subsets of existing sellable stock, never extra units. */
export const RETAIL_LOT_TABLES_DDL = [
  `CREATE TABLE IF NOT EXISTS retail_inventory_lots (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    product_id BIGINT UNSIGNED NOT NULL,
    variant_id BIGINT UNSIGNED NULL,
    kind ENUM('tile_batch','marble_slab') NOT NULL,
    batch_code VARCHAR(80) NOT NULL,
    shade VARCHAR(80) NULL,
    calibre VARCHAR(80) NULL,
    slab_length_ft DECIMAL(10,3) NULL,
    slab_width_ft DECIMAL(10,3) NULL,
    quantity DECIMAL(14,3) NOT NULL,
    remaining_qty DECIMAL(14,3) NOT NULL,
    unit VARCHAR(20) NOT NULL,
    cost_rate DECIMAL(12,2) NOT NULL DEFAULT 0,
    note VARCHAR(255) NULL,
    idempotency_key VARCHAR(80) NOT NULL UNIQUE,
    created_by_admin_id BIGINT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_inventory_lots_target (product_id,variant_id,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS retail_inventory_losses (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    product_id BIGINT UNSIGNED NOT NULL,
    variant_id BIGINT UNSIGNED NULL,
    lot_id BIGINT UNSIGNED NULL,
    reason ENUM('broken','defective','cut_loss','other') NOT NULL,
    origin ENUM('shop','customer_return') NOT NULL DEFAULT 'shop',
    quantity DECIMAL(14,3) NOT NULL,
    unit VARCHAR(20) NOT NULL,
    cost_rate DECIMAL(12,2) NOT NULL DEFAULT 0,
    loss_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
    note VARCHAR(255) NULL,
    invoice_item_id BIGINT UNSIGNED NULL,
    return_id BIGINT UNSIGNED NULL,
    idempotency_key VARCHAR(80) NOT NULL UNIQUE,
    created_by_admin_id BIGINT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_inventory_losses_created (created_at),
    KEY idx_inventory_losses_target (product_id,variant_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS retail_lot_events (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    lot_id BIGINT UNSIGNED NOT NULL,
    event_type ENUM('assign','sale_out','damage_out','unassign') NOT NULL,
    quantity DECIMAL(14,3) NOT NULL,
    invoice_item_id BIGINT UNSIGNED NULL,
    loss_id BIGINT UNSIGNED NULL,
    request_key VARCHAR(80) NULL UNIQUE,
    created_by_admin_id BIGINT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_lot_event_lot (lot_id,id),
    KEY idx_lot_event_invoice_item (invoice_item_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
]

