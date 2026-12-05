import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { capacityBands, capacityFill, unknownCapacity } from './capacityHeatmap.mjs';
import { mapRows, matchingCell } from './model.mjs';
import { Button, color, Tag, ui } from './ui';

export default function WarehouseMap({ items, draft, onCell, onCancel, onVoice }) {
  const [search, setSearch] = useState('');
  const [heatmap, setHeatmap] = useState(false);
  const cells = items ?? [];
  const zones = [...new Set(cells.map(cell => cell.zone))].sort();
  const occupied = cells.filter(cell => cell.occupied).length;
  const matches = useMemo(() => new Set(cells.filter(cell => matchingCell(cell, search)).map(cell => cell.id)), [cells, search]);
  const searching = Boolean(search.trim());

  return (
    <View style={styles.layout}>
      {draft ? (
        <View style={styles.target}>
          <Text style={ui.section}>Выберите ячейку назначения</Text>
          <Text style={ui.muted}>{draft.productName} · из {draft.sourceAddress}</Text>
          <Button label="Отменить перемещение" variant="secondary" onPress={onCancel} />
        </View>
      ) : (
        <View style={styles.metrics}>
          <Metric label="Всего ячеек" value={items ? cells.length : '·'} />
          <Metric label="Занято" value={items ? occupied : '·'} tint />
          <Metric label="Пусто" value={items ? cells.length - occupied : '·'} />
        </View>
      )}
      <View style={ui.row}>
        <TextInput
          accessibilityLabel="Поиск по адресу, названию или артикулу товара"
          placeholder="Адрес, товар или артикул"
          placeholderTextColor={color.muted}
          style={[ui.input, ui.flex]}
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
        {!draft && <Button label="Голосом" variant="secondary" onPress={onVoice} />}
      </View>
      {zones.length > 0 && (
        <View style={styles.mapControls}>
          <Pressable
            accessibilityRole="togglebutton"
            accessibilityState={{ checked: heatmap }}
            style={[styles.mapToggle, heatmap && styles.activeToggle]}
            onPress={() => setHeatmap(current => !current)}
          >
            <Text style={[styles.toggleText, heatmap && styles.activeToggleText]}>Тепловая карта</Text>
          </Pressable>
          {searching && (
            <Text style={[ui.muted, ui.flex]}>На складе: {matches.size}</Text>
          )}
        </View>
      )}
      {zones.length > 0 && (
        <View style={styles.legend}>
          {heatmap ? [...capacityBands, unknownCapacity].map(band => (
            <LegendItem key={band.label} fill={band.color} label={band.label} />
          )) : (
            <>
              <LegendItem occupied label="Занята" />
              <LegendItem label="Пустая" />
            </>
          )}
          {!!draft && <LegendItem source label="Исходная" />}
        </View>
      )}
      {zones.map(zone => {
        const zoneCells = cells.filter(cell => cell.zone === zone);
        const rows = mapRows(zoneCells);
        return (
          <View key={zone} style={styles.map}>
            <View style={ui.between}>
              <Text accessibilityRole="header" style={ui.section}>Зона {zone}</Text>
              <Tag tone="gray">{zoneCells.length} яч.</Tag>
            </View>
            <View style={styles.grid}>
              {rows.map(row => (
                <View key={row[0].id} style={styles.gridLine}>
                  {row.map((cell, column) => cell ? (
                    <CellTile
                      key={cell.id}
                      cell={cell}
                      source={draft?.sourceId === cell.id}
                      dim={searching && !matches.has(cell.id)}
                      heatmap={heatmap}
                      onPress={() => onCell(cell)}
                    />
                  ) : <View key={`empty-${column}`} style={[styles.tile, styles.emptySlot]} />)}
                </View>
              ))}
            </View>
            {searching && (
              <Text style={ui.muted}>Совпадений в зоне: {zoneCells.filter(cell => matches.has(cell.id)).length}</Text>
            )}
          </View>
        );
      })}
      {items?.length === 0 && <View style={ui.panel}><Text style={ui.body}>На складе пока нет ячеек.</Text></View>}
    </View>
  );
}

function Metric({ value, label, tint }) {
  return (
    <View style={[styles.metric, tint && styles.metricTint]}>
      <Text style={styles.metricNumber}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function CellTile({ cell, source, dim, heatmap, onPress }) {
  const amount = cell.stocks.reduce((total, stock) => total + stock.quantity, 0);
  const status = source ? 'Источник' : cell.occupied ? `${amount} шт.` : 'Пусто';
  const fill = heatmap && capacityFill(amount, cell.capacity);
  const fillDescription = fill && (fill.label === 'н/д' ? 'вместимость неизвестна' : `загрузка ${fill.label}`);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${cell.address}, ${status}${fill ? `, ${fillDescription}` : ''}`}
      accessibilityState={{ disabled: source }}
      disabled={source}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile, cell.occupied && styles.occupied, source && styles.source,
        fill && !source && { backgroundColor: fill.color, borderColor: color.line },
        (dim || pressed) && styles.dim,
      ]}
    >
      <Text style={styles.address} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{cell.address}</Text>
      <Text style={styles.cellStatus} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{fill && !source ? fill.label : status}</Text>
    </Pressable>
  );
}

function LegendItem({ label, occupied, source, fill }) {
  return (
    <View style={ui.row}>
      <View style={[styles.legendBox, occupied && styles.occupied, source && styles.source, fill && { backgroundColor: fill }]} />
      <Text style={ui.muted}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  layout: { gap: 16 },
  metrics: { flexDirection: 'row', gap: 8 },
  metric: {
    flex: 1, backgroundColor: color.white, padding: 12, borderWidth: 1,
    borderColor: color.line, borderRadius: 13, minHeight: 82, justifyContent: 'center',
  },
  metricTint: { backgroundColor: color.mint, borderColor: '#CADFC1' },
  metricNumber: { color: color.ink, fontSize: 25, fontWeight: '800', letterSpacing: -0.5 },
  metricLabel: { color: color.muted, fontSize: 13, fontWeight: '600' },
  mapControls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mapToggle: { backgroundColor: color.white, borderRadius: 24, paddingHorizontal: 16, minHeight: 42, justifyContent: 'center', borderWidth: 1, borderColor: color.line },
  activeToggle: { backgroundColor: color.forest, borderColor: color.forest },
  toggleText: { color: color.ink, fontWeight: '700', fontSize: 14 },
  activeToggleText: { color: color.white },
  map: { ...ui.panel, padding: 10 },
  grid: { gap: 6 },
  gridLine: { flexDirection: 'row', gap: 5 },
  tile: {
    flex: 1, minWidth: 0, minHeight: 58, justifyContent: 'center', alignItems: 'center', borderRadius: 9,
    borderWidth: 1, borderColor: color.line, backgroundColor: color.page, gap: 3, paddingHorizontal: 2,
  },
  occupied: { backgroundColor: color.mint, borderColor: '#C4DBBA' },
  emptySlot: { opacity: 0 },
  source: { backgroundColor: color.accent, borderColor: color.green },
  dim: { opacity: 0.43 },
  address: { color: color.ink, fontSize: 12, fontWeight: '800' },
  cellStatus: { color: color.muted, fontSize: 11, fontWeight: '600' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 18, paddingHorizontal: 3 },
  legendBox: { width: 15, height: 15, borderRadius: 4, backgroundColor: color.page, borderWidth: 1, borderColor: '#B9C9BE' },
  target: { backgroundColor: color.mint, borderRadius: 14, gap: 8, padding: 14, borderWidth: 1, borderColor: '#C4DBBA' },
});
