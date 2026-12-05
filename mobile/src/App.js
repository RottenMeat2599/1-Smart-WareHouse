import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { api, isDemo, useWarehouse } from './useWarehouse';
import { movementPayload, productLabel, quantityValue, taskNames } from './model.mjs';
import { Button, color, Message, Route, Sheet, Tag, ui } from './ui';
import TaskSheet from './TaskSheet';
import VoiceSheet from './VoiceSheet';
import WarehouseMap from './WarehouseMap';

const screens = {
  cells: { title: 'Карта склада', tab: 'Карта', glyph: '▦' },
  tasks: { title: 'Задания', tab: 'Задания', glyph: '≡' },
  operations: { title: 'Журнал операций', tab: 'Журнал', glyph: '◷' },
};

const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const timeFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export default function App() {
  return <SafeAreaProvider><WarehouseApp /></SafeAreaProvider>;
}

function WarehouseApp() {
  const [tab, setTab] = useState('cells');
  const [sheet, setSheet] = useState(null);
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const { values, refreshing, refresh, reloadCells } = useWarehouse(tab);
  const snapshot = values[tab];
  const loading = !snapshot?.items && !snapshot?.error;
  const cells = values.cells?.items ?? [];
  const openCell = sheet?.kind === 'cell' && cells.find(cell => cell.id === sheet.cellId);
  const request = useRef(0);
  const pageScroll = useRef(null);

  function navigate(screen) {
    request.current += 1;
    if (screen !== 'cells') setDraft(null);
    setTab(screen);
    setNotice('');
    setActionError('');
  }

  function cellPicked(cell) {
    if (draft) {
      if (cell.id !== draft.sourceId) {
        setDraft({ ...draft, targetId: cell.id, targetAddress: cell.address });
        setSheet({ kind: 'movement' });
      }
    } else {
      setSheet({ kind: 'cell', cellId: cell.id });
    }
  }

  function chooseDestination(cell, stock) {
    setDraft({
      sourceId: cell.id, sourceAddress: cell.address,
      productId: stock.product_id, productName: productLabel(stock),
    });
    setSheet(null);
    pageScroll.current?.scrollTo({ y: 0, animated: true });
  }

  function movementCreated(task) {
    setDraft(null);
    setSheet({ kind: 'created', task });
  }

  async function openTask(listed) {
    const token = ++request.current;
    setActionError('');
    setSheet({ kind: 'taskLoading', id: listed.id });
    try {
      const task = await api.task(listed.id);
      if (token === request.current) setSheet({ kind: 'task', task });
    } catch (failure) {
      if (token === request.current) {
        setSheet(null);
        setActionError(failure.message);
      }
    }
  }

  function taskCompleted(task) {
    setSheet(null);
    setNotice(`Задание №${task.id} выполнено · ${task.actual_quantity} шт.`);
    refresh();
    reloadCells();
  }

  function close() {
    request.current += 1;
    setDraft(null);
    setSheet(null);
  }

  const status = snapshot?.error
    ? 'Нет связи'
    : isDemo ? 'Демо' : snapshot?.updated ? 'Подключено' : 'Подключение';

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={color.forest} />
      <View style={styles.header}>
        <View style={styles.headerInner}>
          <View style={ui.between}>
            <View style={ui.row}>
              <View style={styles.brandIcon} accessibilityElementsHidden importantForAccessibility="no">
                {[0, 1, 2, 3].map(tile => <View key={tile} style={[styles.brandTile, tile === 3 && styles.brandTileLast]} />)}
              </View>
              <Text style={styles.brandWord}>Склад WMS</Text>
            </View>
            <View style={styles.status}>
              <View style={[styles.dot, snapshot?.error && styles.badDot]} />
              <Text style={styles.statusText}>{status}</Text>
            </View>
          </View>
          <Text accessibilityRole="header" style={styles.headerTitle}>{screens[tab].title}</Text>
          <Text style={styles.headerMeta}>
            {tab === 'cells' ? 'Ячейки и текущие остатки' : tab === 'tasks' ? 'Операции к выполнению' : 'Подтверждённые операции'}
          </Text>
        </View>
      </View>
      <ScrollView
        ref={pageScroll}
        style={styles.scroll}
        contentContainerStyle={styles.scrollBody}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => refresh(true)} tintColor={color.green} colors={[color.green]} />}
      >
        {loading && <ActivityIndicator size="large" color={color.green} accessibilityLabel="Загрузка" />}
        {!!snapshot?.error && (
          <View style={ui.vertical}>
            <Message error>{snapshot.error}{snapshot.updated ? ` Последнее обновление в ${timeFormat.format(snapshot.updated)}.` : ''}</Message>
            <Button label="Обновить" variant="secondary" busy={refreshing} onPress={() => refresh(true)} />
          </View>
        )}
        <Message>{notice}</Message>
        <Message error>{actionError}</Message>
        {tab === 'cells' && !loading && (
          <WarehouseMap key="warehouse-map" items={snapshot?.items} draft={draft} onCell={cellPicked} onCancel={close} onVoice={() => setSheet({ kind: 'voice' })} />
        )}
        {tab === 'tasks' && snapshot?.items && <Tasks tasks={snapshot.items} onOpen={openTask} />}
        {tab === 'operations' && snapshot?.items && <Operations operations={snapshot.items} />}
      </ScrollView>
      <SafeAreaView edges={['bottom']} style={styles.footer}>
        <View style={styles.tabs}>
          {Object.entries(screens).map(([key, screen]) => (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === key }}
              style={[styles.tab, tab === key && styles.tabActive]}
              onPress={() => navigate(key)}
            >
              <Text style={[styles.tabIcon, tab === key && styles.tabTextActive]}>{screen.glyph}</Text>
              <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{screen.tab}</Text>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
      {openCell && <CellSheet cell={openCell} close={close} chooseDestination={chooseDestination} />}
      {sheet?.kind === 'cell' && !openCell && <Sheet title="Ячейка" onClose={close}><Message error>Ячейка больше не доступна на карте.</Message></Sheet>}
      {sheet?.kind === 'movement' && draft && <MovementSheet draft={draft} cells={cells} close={() => setSheet(null)} created={movementCreated} />}
      {sheet?.kind === 'created' && (
        <Sheet title={`Задание №${sheet.task.id} создано`} onClose={close}>
          <View style={ui.panel}>
            <Tag tone="amber">Ожидает подтверждения</Tag>
            <Text style={ui.strong}>{productLabel(sheet.task)}</Text>
            <Route from={sheet.task.source_address} to={sheet.task.target_address} />
            <Text style={ui.body}>{sheet.task.planned_quantity} шт.</Text>
          </View>
          <Text style={ui.muted}>Остатки обновятся после подтверждения задания кладовщиком.</Text>
          <Button label="К списку заданий" onPress={() => { close(); navigate('tasks'); }} />
        </Sheet>
      )}
      {sheet?.kind === 'taskLoading' && (
        <Sheet title={`Задание №${sheet.id}`} onClose={close}><ActivityIndicator color={color.green} /></Sheet>
      )}
      {sheet?.kind === 'task' && <TaskSheet key={sheet.task.id} task={sheet.task} close={close} onComplete={taskCompleted} onError={refresh} />}
      {sheet?.kind === 'voice' && <VoiceSheet close={close} />}
    </SafeAreaView>
  );
}

function CellSheet({ cell, close, chooseDestination }) {
  return (
    <Sheet title={cell.address} onClose={close}>
      <View style={ui.row}>
        <Tag tone={cell.occupied ? 'green' : 'gray'}>{cell.occupied ? 'Занята' : 'Пустая'}</Tag>
        {cell.capacity != null && <Text style={ui.muted}>Вместимость {cell.capacity}</Text>}
      </View>
      {cell.stocks.length > 0 ? cell.stocks.map(stock => (
        <View key={stock.product_id} style={ui.panel}>
          <View style={ui.between}>
            <Text style={[ui.strong, ui.flex]}>{productLabel(stock)}</Text>
            <Text style={ui.strong}>{stock.quantity} шт.</Text>
          </View>
          <Button label="Переместить" variant="secondary" onPress={() => chooseDestination(cell, stock)} />
        </View>
      )) : <View style={ui.panel}><Text style={ui.body}>В ячейке нет товаров.</Text></View>}
    </Sheet>
  );
}

function MovementSheet({ draft, cells, close, created }) {
  const [quantity, setQuantity] = useState('1');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const locked = useRef(false);
  const source = cells.find(cell => cell.id === draft.sourceId);
  const target = cells.find(cell => cell.id === draft.targetId);
  const stock = source?.stocks.find(item => item.product_id === draft.productId);
  const available = stock?.quantity ?? 0;
  const amount = quantityValue(quantity, Math.min(available, 2147483647));

  async function create() {
    if (locked.current || uncertain || !amount || !target) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      created(await api.createMovement(movementPayload(draft, amount)));
    } catch (failure) {
      setUncertain(!!failure.uncertain);
      setError(failure.uncertain
        ? 'Сервер не подтвердил создание. Проверьте список заданий перед повторной отправкой.'
        : failure.message);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <Sheet title="Новое перемещение" onClose={busy ? undefined : close}>
      <View style={ui.panel}>
        <Text style={ui.strong}>{draft.productName}</Text>
        <Route from={draft.sourceAddress} to={draft.targetAddress} />
        <Text style={ui.muted}>В исходной ячейке {available} шт.</Text>
      </View>
      <Text style={ui.strong}>Количество к перемещению</Text>
      <TextInput
        accessibilityLabel="Количество к перемещению"
        keyboardType="number-pad"
        style={ui.input}
        value={quantity}
        onChangeText={setQuantity}
        editable={!busy && !uncertain}
      />
      {available > 0 && quantity !== '' && !amount && <Text style={ui.muted}>Введите целое число в пределах остатка.</Text>}
      {available === 0 && <Message error>В исходной ячейке больше нет этого товара.</Message>}
      {!target && <Message error>Ячейка назначения больше не доступна на карте.</Message>}
      <Message error>{error}</Message>
      <Button label="Создать задание" busy={busy} disabled={!amount || !target || uncertain} onPress={create} />
      <Button label={uncertain ? 'К карте склада' : 'Выбрать другую ячейку'} variant="secondary" disabled={busy} onPress={close} />
    </Sheet>
  );
}

function Tasks({ tasks, onOpen }) {
  if (!tasks.length) return <View style={ui.panel}><Text style={ui.body}>Нет заданий к выполнению.</Text></View>;
  return (
    <View style={ui.vertical}>
      {tasks.map(task => (
        <Pressable
          key={task.id}
          accessibilityRole="button"
          accessibilityLabel={`Задание №${task.id} · ${taskNames[task.type]} · ${productLabel(task)}`}
          style={({ pressed }) => [ui.panel, pressed && styles.pressed]}
          onPress={() => onOpen(task)}
        >
          <View style={ui.between}>
            <Text style={ui.eyebrow}>ЗАДАНИЕ №{task.id}</Text>
            <Tag tone="amber">Ожидает</Tag>
          </View>
          <Text style={ui.section}>{taskNames[task.type]}</Text>
          <View style={ui.between}>
            <Text style={[ui.body, ui.flex]}>{productLabel(task)}</Text>
            <Text style={ui.strong}>{task.planned_quantity} шт.</Text>
          </View>
          <Route from={task.source_address} to={task.target_address} />
        </Pressable>
      ))}
    </View>
  );
}

function Operations({ operations }) {
  if (!operations.length) return <View style={ui.panel}><Text style={ui.body}>Журнал пока пуст.</Text></View>;
  return (
    <View style={ui.vertical}>
      {operations.map(operation => (
        <View key={operation.id} style={ui.panel}>
          <View style={ui.between}>
            <Text style={[ui.section, ui.flex]}>{taskNames[operation.type]}</Text>
            <Text style={ui.muted}>{dateFormat.format(new Date(operation.created_at))}</Text>
          </View>
          <View style={ui.between}>
            <Text style={[ui.body, ui.flex]}>{productLabel(operation)}</Text>
            <Text style={ui.strong}>{operation.quantity} шт.</Text>
          </View>
          <Route from={operation.source_address} to={operation.target_address} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.forest },
  header: { backgroundColor: color.forest, alignItems: 'center' },
  headerInner: { width: '100%', maxWidth: 650, paddingHorizontal: 19, paddingTop: 16, paddingBottom: 21, gap: 5 },
  brandIcon: {
    backgroundColor: color.accent, width: 34, height: 34, borderRadius: 10, padding: 8,
    flexDirection: 'row', flexWrap: 'wrap', gap: 2,
  },
  brandTile: { backgroundColor: color.forest, height: 8, width: 8, borderRadius: 2 },
  brandTileLast: { opacity: 0.48 },
  brandWord: { color: color.white, fontWeight: '700', fontSize: 16 },
  status: { ...ui.row, gap: 6, backgroundColor: color.softForest, borderRadius: 20, paddingHorizontal: 10, minHeight: 28 },
  statusText: { color: '#E8F7E5', fontSize: 12, fontWeight: '700' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: color.accent },
  badDot: { backgroundColor: '#F6AE9D' },
  headerTitle: { color: color.white, fontWeight: '800', fontSize: 34, letterSpacing: -1, marginTop: 19 },
  headerMeta: { color: '#C5DCCB', fontSize: 14 },
  scroll: { flex: 1, backgroundColor: color.page },
  scrollBody: { alignSelf: 'center', width: '100%', maxWidth: 650, padding: 16, paddingBottom: 26, gap: 14 },
  footer: { backgroundColor: color.white, borderTopColor: color.line, borderTopWidth: 1 },
  tabs: { flexDirection: 'row', alignSelf: 'center', width: '100%', maxWidth: 650, gap: 6, paddingHorizontal: 10, paddingVertical: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 53, gap: 2, borderRadius: 12 },
  tabActive: { backgroundColor: color.mint },
  tabText: { color: color.muted, fontSize: 13, fontWeight: '700' },
  tabTextActive: { color: color.forest },
  tabIcon: { color: color.muted, fontSize: 22, lineHeight: 22, fontWeight: '700' },
  pressed: { opacity: 0.65 },
});
