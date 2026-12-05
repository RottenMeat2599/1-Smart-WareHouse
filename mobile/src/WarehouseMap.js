import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { capacityBands, capacityFill, unknownCapacity } from './capacityHeatmap.mjs';
import { mapGrid, matchingCell } from './model.mjs';
import { Button, color, Tag, ui } from './ui';

export default function WarehouseMap({ items, draft, onCell, onCancel, onVoice }) {
  const [pickedZone, setPickedZone] = useState('');
  const [search, setSearch] = useState('');
  const [width, setWidth] = useState(0);
  const [heatmap, setHeatmap] = useState(false);
  const cells = items ?? [];
  const zones = [...new Set(cells.map(cell => cell.zone))].sort();
  const zone = zones.includes(pickedZone) ? pickedZone : zones[0];
  const zoneCells = cells.filter(cell => cell.zone === zone);
  const occupied = cells.filter(cell => cell.occupied).length;
  const matches = useMemo(() => new Set(cells.filter(cell => matchingCell(cell, search)).map(cell => cell.id)), [cells, search]);
  const grid = mapGrid(zoneCells);
  const availableWidth = Math.max(0, width - 32);
  const cellWidth = Math.max(62, Math.floor((availableWidth - 28 - 7 * grid.columns.length) / Math.max(1, grid.columns.length)));

  useEffect(() => {
    if (draft?.sourceZone) setPickedZone(draft.sourceZone);
  }, [draft?.sourceZone]);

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
        <View style={styles.zoneBar}>
          {zones.map(item => (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityState={{ selected: item === zone }}
              style={[styles.zone, item === zone && styles.activeZone]}
              onPress={() => setPickedZone(item)}
            >
              <Text style={[styles.zoneText, item === zone && styles.activeZoneText]}>Зона {item}</Text>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="togglebutton"
            accessibilityState={{ checked: heatmap }}
            style={[styles.zone, heatmap && styles.activeZone]}
            onPress={() => setHeatmap(current => !current)}
          >
            <Text style={[styles.zoneText, heatmap && styles.activeZoneText]}>Тепловая карта</Text>
          </Pressable>
        </View>
      )}
      {zone && (
        <View style={styles.map} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
          <View style={ui.between}>
            <Text accessibilityRole="header" style={ui.section}>Зона {zone}</Text>
            <Tag tone="gray">{zoneCells.length} яч.</Tag>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator keyboardShouldPersistTaps="handled">
            <View style={styles.grid}>
              <View style={styles.gridLine}>
                <View style={styles.axis} />
                {grid.columns.map(column => (
                  <Text key={column} style={[styles.axisText, { width: cellWidth }]}>{column}</Text>
                ))}
              </View>
              {grid.rows.map(row => (
                <View key={row} style={styles.gridLine}>
                  <Text style={[styles.axisText, styles.axis]}>{row}</Text>
                  {grid.columns.map(column => {
                    const cell = grid.at(row, column);
                    return cell ? (
                      <CellTile
                        key={column}
                        cell={cell}
                        width={cellWidth}
                        source={draft?.sourceId === cell.id}
                        dim={!!search.trim() && !matches.has(cell.id)}
                        heatmap={heatmap}
                        onPress={() => onCell(cell)}
                      />
                    ) : <View key={column} style={{ width: cellWidth }} />;
                  })}
                </View>
              ))}
            </View>
          </ScrollView>
          {search.trim() && (
            <Text style={ui.muted}>Совпадений в этой зоне: {zoneCells.filter(cell => matches.has(cell.id)).length}. На складе: {matches.size}.</Text>
          )}
        </View>
      )}
      {isEmpty(items) && <View style={ui.panel}><Text style={ui.body}>На складе пока нет ячеек.</Text></View>}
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
    </View>
  );
}

const isEmpty = items => items && items.length === 0;

function Metric({ value, label, tint }) {
  return (
    <View style={[styles.metric, tint && styles.metricTint]}>
      <Text style={styles.metricNumber}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function CellTile({ cell, width, source, dim, heatmap, onPress }) {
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
        styles.tile, { width }, cell.occupied && styles.occupied, source && styles.source,
        fill && !source && { backgroundColor: fill.color, borderColor: color.line },
        (dim || pressed) && styles.dim,
      ]}
    >
      <Text style={styles.address} numberOfLines={1}>{cell.address}</Text>
      <Text style={styles.cellStatus}>{fill && !source ? fill.label : status}</Text>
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
  zoneBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  zone: { backgroundColor: color.white, borderRadius: 24, paddingHorizontal: 16, minHeight: 42, justifyContent: 'center', borderWidth: 1, borderColor: color.line },
  activeZone: { backgroundColor: color.forest, borderColor: color.forest },
  zoneText: { color: color.ink, fontWeight: '700', fontSize: 14 },
  activeZoneText: { color: color.white },
  map: { ...ui.panel, padding: 15 },
  grid: { gap: 7 },
  gridLine: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  axis: { width: 21 },
  axisText: { textAlign: 'center', color: color.muted, fontWeight: '700', fontSize: 12 },
  tile: {
    minHeight: 65, justifyContent: 'center', alignItems: 'center', borderRadius: 9,
    borderWidth: 1, borderColor: color.line, backgroundColor: color.page, gap: 3, paddingHorizontal: 3,
  },
  occupied: { backgroundColor: color.mint, borderColor: '#C4DBBA' },
  source: { backgroundColor: color.accent, borderColor: color.green },
  dim: { opacity: 0.43 },
  address: { color: color.ink, fontSize: 14, fontWeight: '800' },
  cellStatus: { color: color.muted, fontSize: 12, fontWeight: '600' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 18, paddingHorizontal: 3 },
  legendBox: { width: 15, height: 15, borderRadius: 4, backgroundColor: color.page, borderWidth: 1, borderColor: '#B9C9BE' },
  target: { backgroundColor: color.mint, borderRadius: 14, gap: 8, padding: 14, borderWidth: 1, borderColor: '#C4DBBA' },
});
