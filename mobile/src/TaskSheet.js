import React, { useRef, useState } from 'react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from './useWarehouse';
import { confirmationPayload, productLabel, quantityValue, taskNames } from './model.mjs';
import { Button, color, Message, Route, Sheet, Tag, ui } from './ui';

export default function TaskSheet({ task, close, onComplete, onError }) {
  const [quantity, setQuantity] = useState(String(task.planned_quantity));
  const [code, setCode] = useState('');
  const [verified, setVerified] = useState(null);
  const [addressesChecked, setAddressesChecked] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [checkStatus, setCheckStatus] = useState(false);
  const locked = useRef(false);
  const isPicking = task.type === 'picking';
  const amount = quantityValue(quantity, task.planned_quantity);
  const canConfirm = !scanning && addressesChecked && amount && (!isPicking || verified?.code === code.trim());

  function toggleScanner() {
    if (!scanning) {
      setVerified(null);
      setError('');
    }
    setScanning(!scanning);
  }

  async function verify(value) {
    if (locked.current || !value) return;
    locked.current = true;
    setScanning(false);
    setCode(value);
    setVerified(null);
    setError('');
    setBusy('code');
    try {
      const product = await api.validateCode(task.id, value);
      setVerified({ code: value, name: product.name });
    } catch (failure) {
      setError(failure.message);
    } finally {
      locked.current = false;
      setBusy('');
    }
  }

  async function reconcile() {
    try {
      const latest = await api.task(task.id);
      if (latest.status === 'completed') onComplete(latest);
      else {
        setCheckStatus(false);
        setError('Задание ещё ожидает подтверждения. Можно повторить отправку.');
      }
    } catch {
      setCheckStatus(true);
      setError('Статус задания пока неизвестен. Проверьте его после восстановления связи.');
    }
  }

  async function confirm() {
    if (locked.current || (!canConfirm && !checkStatus)) return;
    locked.current = true;
    setBusy('confirm');
    setError('');
    try {
      if (checkStatus) await reconcile();
      else onComplete(await api.confirmTask(task.id, confirmationPayload(task, amount, code.trim())));
    } catch (failure) {
      if (failure.uncertain || failure.code === 'TASK_ALREADY_COMPLETED') await reconcile();
      else {
        setError(failure.message);
        onError();
      }
    } finally {
      locked.current = false;
      setBusy('');
    }
  }

  return (
    <Sheet title={`Задание №${task.id}`} onClose={busy ? undefined : close}>
      <View style={ui.panel}>
        <View style={ui.between}>
          <Text style={[ui.section, ui.flex]}>{taskNames[task.type]}</Text>
          <Tag tone={task.status === 'pending' ? 'amber' : 'green'}>
            {task.status === 'pending' ? 'Ожидает' : 'Выполнено'}
          </Tag>
        </View>
        <Text style={ui.strong}>{productLabel(task)}</Text>
        <Route from={task.source_address} to={task.target_address} />
        <Text style={ui.muted}>По плану {task.planned_quantity} шт.</Text>
      </View>
      {task.status === 'completed' ? (
        <Message>Подтверждено {task.actual_quantity} шт.</Message>
      ) : (
        <>
          {isPicking && (
            <View style={ui.vertical}>
              <Text style={ui.strong}>Код товара</Text>
              <Button
                label={scanning ? 'Закрыть камеру' : 'Сканировать код'}
                variant="secondary"
                disabled={!!busy || checkStatus}
                onPress={toggleScanner}
              />
              {scanning && <Scanner onScan={verify} />}
              <View style={ui.row}>
                <TextInput
                  accessibilityLabel="Код товара"
                  placeholder="Введите код товара"
                  placeholderTextColor={color.muted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!scanning && !busy && !checkStatus}
                  style={[ui.input, ui.flex]}
                  value={code}
                  onChangeText={value => {
                    setCode(value);
                    setVerified(null);
                    setError('');
                  }}
                  onSubmitEditing={() => { if (!scanning && !checkStatus) verify(code.trim()); }}
                />
                <Button label="Проверить" variant="secondary" disabled={scanning || !code.trim() || !!busy || checkStatus} busy={busy === 'code'} onPress={() => verify(code.trim())} />
              </View>
              {verified && <Message>Код подтверждён · {verified.name}</Message>}
            </View>
          )}
          <View style={ui.vertical}>
            <Text style={ui.strong}>Фактическое количество</Text>
            <TextInput
              accessibilityLabel="Фактическое количество"
              keyboardType="number-pad"
              editable={!busy && !checkStatus}
              style={ui.input}
              value={quantity}
              onChangeText={setQuantity}
            />
            {quantity !== '' && !amount && <Text style={ui.muted}>Целое число от 1 до {task.planned_quantity}.</Text>}
          </View>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: addressesChecked, disabled: !!busy || checkStatus }}
            disabled={!!busy || checkStatus}
            onPress={() => setAddressesChecked(previous => !previous)}
            style={styles.check}
          >
            <View style={[styles.box, addressesChecked && styles.checkedBox]}>
              {addressesChecked && <Text style={styles.checkMark}>✓</Text>}
            </View>
            <Text style={[ui.body, ui.flex]}>{task.type === 'movement' ? 'Адреса ячеек сверены' : 'Адрес ячейки сверен'}</Text>
          </Pressable>
          <Message error>{error}</Message>
          <Button
            label={checkStatus ? 'Проверить статус задания' : 'Подтвердить задание'}
            disabled={(!canConfirm && !checkStatus) || busy === 'code'}
            busy={busy === 'confirm'}
            onPress={confirm}
          />
        </>
      )}
    </Sheet>
  );
}

function Scanner({ onScan }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [error, setError] = useState('');
  const scanned = useRef(false);

  if (!permission) return <Text style={ui.muted}>Проверяем доступ к камере…</Text>;
  if (!permission.granted) {
    return (
      <View style={ui.vertical}>
        <Message>{permission.canAskAgain ? 'Для сканирования нужен доступ к камере.' : 'Разрешите камеру в настройках устройства или введите код вручную.'}</Message>
        {permission.canAskAgain && <Button label="Разрешить камеру" onPress={() => requestPermission().catch(() => setError('Камера недоступна.'))} />}
        <Message error>{error}</Message>
      </View>
    );
  }
  if (error) return <Message error>{error}</Message>;

  return (
    <View style={styles.cameraBox}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'qr', 'code128'] }}
        onMountError={() => setError('Камера недоступна. Можно ввести код вручную.')}
        onBarcodeScanned={({ data }) => {
          if (scanned.current || !data?.trim()) return;
          scanned.current = true;
          onScan(data.trim());
        }}
      />
      <View pointerEvents="none" style={styles.cameraGuide} />
    </View>
  );
}

const styles = StyleSheet.create({
  check: { ...ui.row, minHeight: 48, paddingVertical: 6 },
  box: {
    width: 26, height: 26, borderRadius: 6, backgroundColor: color.white, borderWidth: 1,
    borderColor: color.muted, alignItems: 'center', justifyContent: 'center',
  },
  checkedBox: { backgroundColor: color.forest, borderColor: color.forest },
  checkMark: { color: color.white, fontSize: 17, fontWeight: '800' },
  cameraBox: { height: 220, overflow: 'hidden', borderRadius: 14, justifyContent: 'center', alignItems: 'center', backgroundColor: color.forest },
  cameraGuide: { width: '75%', height: '48%', borderRadius: 12, borderWidth: 2, borderColor: color.accent },
});
