package seeds

import (
	"context"
	_ "embed"
	"fmt"

	"github.com/jackc/pgx/v5"
)

// Existing demo warehouses use the original product and cell IDs.
//
//go:embed legacy_demo_layout.json
var legacyDemoLayout []byte

// Match the old demo layout and catalogue so loading the demo does not change a custom warehouse.
func upgradeDemoLayout(ctx context.Context, tx pgx.Tx) (bool, error) {
	var legacy bool
	err := tx.QueryRow(ctx, `
		SELECT (SELECT count(*) = 24 AND bool_and(
			id BETWEEN 1 AND 24
			AND zone = CASE WHEN id <= 12 THEN 'A' ELSE 'B' END
			AND "row" = (id - 1) % 12 / 4 + 1
			AND "column" = (id - 1) % 4 + 1
			AND address = format('%s-%s-%s', zone, "row", "column")
			AND capacity IS NOT DISTINCT FROM 100
		) FROM cells)
		AND (SELECT jsonb_agg(jsonb_build_object('id', id, 'name', name, 'sku', sku, 'code', code) ORDER BY id)
			IS NOT DISTINCT FROM ($1::jsonb -> 'products') FROM products)
	`, legacyDemoLayout).Scan(&legacy)
	if err != nil {
		return false, fmt.Errorf("identify legacy demo layout: %w", err)
	}
	if !legacy {
		return reshapeFlatDemoLayout(ctx, tx)
	}
	if _, err := tx.Exec(ctx, "ALTER TABLE cells ALTER COLUMN id RESTART WITH 41"); err != nil {
		return false, fmt.Errorf("advance demo cell identity: %w", err)
	}
	// Free the new grid positions before moving cells across the unique coordinates.
	if _, err := tx.Exec(ctx, `UPDATE cells SET "row" = "row" + 4`); err != nil {
		return false, fmt.Errorf("free legacy demo grid positions: %w", err)
	}

	// Retain the IDs used by existing stocks, tasks and operations.
	_, err = tx.Exec(ctx, `
		WITH layout AS (
			SELECT * FROM jsonb_to_recordset($1::jsonb -> 'cells')
				AS cell(id bigint, address text, zone text, "row" integer, "column" integer, capacity integer)
		), renumbered AS (
			UPDATE cells c SET address = layout.address, "row" = layout."row", "column" = layout."column"
			FROM layout WHERE c.id = layout.id
		)
		INSERT INTO cells(id, address, zone, "row", "column", capacity)
		SELECT id, address, zone, "row", "column", capacity FROM layout WHERE id > 24
	`, legacyDemoLayout)
	if err != nil {
		return false, fmt.Errorf("update legacy demo layout: %w", err)
	}
	return true, nil
}

func reshapeFlatDemoLayout(ctx context.Context, tx pgx.Tx) (bool, error) {
	tag, err := tx.Exec(ctx, `
		WITH known_demo AS (
			SELECT data FROM (VALUES ($1::jsonb), ($2::jsonb)) AS seeds(data)
			WHERE data -> 'products' = (
				SELECT jsonb_agg(jsonb_build_object('id', id, 'name', name, 'sku', sku, 'code', code) ORDER BY id)
				FROM products)
		), layout AS (
			SELECT cell.* FROM known_demo, jsonb_to_recordset(data -> 'cells')
				AS cell(id bigint, address text, zone text, "row" integer, "column" integer, capacity integer)
		)
		UPDATE cells c SET "row" = layout."row", "column" = layout."column"
		FROM layout
		WHERE c.id = layout.id AND layout."row" > 1
			AND (SELECT count(*) FROM cells) = 40
			AND (SELECT count(*) FROM cells old JOIN layout USING (id, address, zone)
				WHERE old."row" = 1 AND old.address = format('%s-1-%s', old.zone, old."column")
					AND old.capacity IS NOT DISTINCT FROM layout.capacity) = 40
	`, demo, legacyDemoLayout)
	if err != nil {
		return false, fmt.Errorf("reshape flat demo layout: %w", err)
	}
	return tag.RowsAffected() > 0, nil
}
