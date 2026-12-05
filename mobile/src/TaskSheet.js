import React, { useEffect, useRef, useState } from 'react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Speech from 'expo-speech';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from './useWarehouse';
import { checkLocationQr } from './locationQr.mjs';
import { confirmationPayload, productLabel, quantityValue, taskNames } from './model.mjs';
import { russianSpeechLanguage } from './russianSpeech';
import { Button, color, Message, Route, Sheet, Tag, ui } from './ui';

const productBarcodeTypes = ['ean13', 'qr', 'code128'];
const locationBarcodeTypes = ['qr'];

export default function TaskSheet({ task, close, onComplete, onError }) {
  const [quantity, setQuantity] = useState(String(task.planned_quantity));
  const [code, setCode] = useState('');
  const [verified, setVerified] = useState(null);
  const [addressChecks, setAddressChecks] = useState({});
  const [qrFeedback, setQrFeedback] = useState(null);
  const [scanning, setScanning] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [checkStatus, setCheckStatus] = useState(false);
  const locked = useRef(false);
  const scannerSession = useRef(null);
  const qrSpeechRequest = useRef(0);
  const isPicking = task.type === 'picking';
  const amount = quantityValue(quantity, task.planned_quantity);
  const locations = [
    { role: 'source', label: 'Откуда', address: task.source_address },
    { role: 'target', label: 'Куда', address: task.target_address },
  ].filter(location => location.address);
  const addressesChecked = locations.length > 0 && locations.every(({ role, address }) => addressChecks[role]?.address === address);
  const canConfirm = !scanning && addressesChecked && amount && (!isPicking || verified?.code === code.trim());

  useEffect(() => () => {
    scannerSession.current = null;
    qrSpeechRequest.current += 1;
    Speech.stop().catch(() => {});
  }, []);

  function clearQrFeedback() {
    qrSpeechRequest.current += 1;
    setQrFeedback(null);
    Speech.stop().catch(() => {});
  }

  async function sayQrResult(role, result) {
    const request = ++qrSpeechRequest.current;
    setQrFeedback({ role, error: result.error, speechFailed: false });
    const onError = () => {
      if (qrSpeechRequest.current === request) {
        setQrFeedback({ role, error: result.error, speechFailed: true });
      }
    };
    try {
      await Speech.stop();
      if (qrSpeechRequest.current === request) {
        Speech.speak(result.speech, { language: russianSpeechLanguage, onError });
      }
    } catch {
      onError();
    }
  }

  function toggleScanner(role) {
    if (locked.current || checkStatus) return;
    if (scannerSession.current?.role === role) {
      scannerSession.current = null;
      setScanning(null);
      return;
    }
    const session = { role };
    scannerSession.current = session;
    setScanning(session);
    setError('');
    clearQrFeedback();
    if (role === 'product') setVerified(null);
    else setAddressChecks(previous => ({ ...previous, [role]: null }));
  }

  function handleScan(session, value) {
    if (session !== scannerSession.current || locked.current) return;
    scannerSession.current = null;
    setScanning(null);
    if (session.role === 'product') {
      verify(value);
      return;
    }

    const { role, address } = locations.find(location => location.role === session.role);
    const result = checkLocationQr(value, address);
    if (!result.error) {
      setAddressChecks(previous => ({ ...previous, [role]: { address, method: 'qr' } }));
    }
    sayQrResult(role, result);
  }

  function toggleManualCheck(role, address) {
    if (scannerSession.current || locked.current || checkStatus) return;
    setError('');
    clearQrFeedback();
    setAddressChecks(previous => ({
      ...previous,
      [role]: previous[role]?.address === address ? null : { address, method: 'manual' },
    }));
  }

  async function verify(value) {
    if (scannerSession.current || locked.current || !value) return;
    locked.current = true;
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
    if (scannerSession.current || locked.current || (!canConfirm && !checkStatus)) return;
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
                label={scanning?.role === 'product' ? 'Закрыть камеру' : 'Сканировать код'}
                variant="secondary"
                disabled={!!busy || checkStatus || (!!scanning && scanning.role !== 'product')}
                onPress={() => toggleScanner('product')}
              />
              {scanning?.role === 'product' && (
                <Scanner barcodeTypes={productBarcodeTypes} onScan={value => handleScan(scanning, value)} />
              )}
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
          <View style={ui.vertical}>
            <Text style={ui.strong}>Проверка ячеек</Text>
            {locations.map(({ role, label, address }) => {
              const check = addressChecks[role];
              const checked = check?.address === address;
              const qrChecked = checked && check.method === 'qr';
              const scanningLocation = scanning?.role === role;
              const manualDisabled = !!busy || checkStatus || !!scanning;
              return (
                <View key={role} style={ui.panel}>
                  <View style={ui.between}>
                    <Text style={ui.strong}>{label} · {address}</Text>
                    {qrChecked && <Tag>QR подтверждён</Tag>}
                  </View>
                  <Button
                    label={scanningLocation ? 'Закрыть камеру' : `Сканировать QR ${address}`}
                    variant="secondary"
                    disabled={!!busy || checkStatus || (!!scanning && !scanningLocation)}
                    onPress={() => toggleScanner(role)}
                  />
                  {scanningLocation && (
                    <Scanner
                      barcodeTypes={locationBarcodeTypes}
                      fallback="Можно сверить адрес вручную."
                      onScan={value => handleScan(scanning, value)}
                    />
                  )}
                  {qrFeedback?.role === role && <Message error>{qrFeedback.error}</Message>}
                  {qrFeedback?.role === role && qrFeedback.speechFailed && (
                    <Text style={ui.muted}>Озвучивание недоступно. Проверьте русский голос в настройках устройства.</Text>
                  )}
                  {!qrChecked && (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityLabel={`Адрес ${address} сверен вручную`}
                      accessibilityState={{ checked, disabled: manualDisabled }}
                      disabled={manualDisabled}
                      onPress={() => toggleManualCheck(role, address)}
                      style={styles.check}
                    >
                      <View style={[styles.box, checked && styles.checkedBox]}>
                        {checked && <Text style={styles.checkMark}>✓</Text>}
                      </View>
                      <Text style={[ui.body, ui.flex]}>Адрес сверен вручную</Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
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

function Scanner({ barcodeTypes, fallback = 'Можно ввести код вручную.', onScan }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [error, setError] = useState('');
  const scanned = useRef(false);

  if (!permission) return <Text style={ui.muted}>Проверяем доступ к камере…</Text>;
  if (!permission.granted) {
    return (
      <View style={ui.vertical}>
        <Message>{permission.canAskAgain ? 'Для сканирования нужен доступ к камере.' : `Разрешите камеру в настройках устройства. ${fallback}`}</Message>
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
        barcodeScannerSettings={{ barcodeTypes }}
        onMountError={() => setError(`Камера недоступна. ${fallback}`)}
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
