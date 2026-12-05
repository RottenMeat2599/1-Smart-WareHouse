import React, { useEffect, useRef, useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule as recognizer, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { parseAddress, productLabel, stockSpeech } from './model.mjs';
import { api } from './useWarehouse';
import { Button, color, Message, Sheet, Tag, ui } from './ui';

// Expo Speech on Android passes this value to Locale.Builder.setLanguage.
const speechLanguage = Platform.OS === 'android' ? 'ru' : 'ru-RU';

export default function VoiceSheet({ close }) {
  const [query, setQuery] = useState('');
  const [cell, setCell] = useState(null);
  const [error, setError] = useState('');
  const [speechError, setSpeechError] = useState('');
  const [starting, setStarting] = useState(false);
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const active = useRef(true);
  const voiceSession = useRef(false);
  const requestId = useRef(0);
  const speechId = useRef(0);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (voiceSession.current) recognizer.abort();
      Speech.stop().catch(() => {});
    };
  }, []);

  async function speak(resolved) {
    const id = ++speechId.current;
    setSpeechError('');
    function onError() {
      if (active.current && speechId.current === id) {
        setSpeechError('Озвучивание недоступно. Проверьте русский голос в настройках устройства.');
      }
    }
    try {
      await Speech.stop();
      if (active.current && speechId.current === id) {
        Speech.speak(stockSpeech(resolved), { language: speechLanguage, onError });
      }
    } catch {
      onError();
    }
  }

  async function lookup(value, speakResult = false) {
    const id = ++requestId.current;
    ++speechId.current;
    Speech.stop().catch(() => {});
    setSpeechError('');
    setCell(null);
    setError('');
    const address = parseAddress(value);
    if (!address) {
      setLoading(false);
      setError('Не удалось распознать адрес. Произнесите «Остатки в ячейке А-1-1» или введите адрес.');
      return;
    }
    setLoading(true);
    try {
      const result = await api.cellByAddress(address);
      if (!active.current || requestId.current !== id) return;
      setCell(result);
      if (speakResult) speak(result);
    } catch (failure) {
      if (active.current && requestId.current === id) {
        setError(failure.code === 'CELL_NOT_FOUND' ? `Ячейка ${address} не найдена.` : failure.message);
      }
    } finally {
      if (active.current && requestId.current === id) setLoading(false);
    }
  }

  useSpeechRecognitionEvent('end', () => {
    voiceSession.current = false;
    setListening(false);
  });
  useSpeechRecognitionEvent('error', event => {
    voiceSession.current = false;
    setListening(false);
    if (event.error === 'aborted') return;
    setError(event.error === 'no-speech' || event.error === 'no-match'
      ? 'Речь не распознана. Попробуйте ещё раз или введите адрес.'
      : 'Распознавание речи недоступно. Проверьте микрофон, сеть или введите адрес.');
  });
  useSpeechRecognitionEvent('nomatch', () => setError('Речь не распознана. Попробуйте ещё раз или введите адрес.'));
  useSpeechRecognitionEvent('result', event => {
    if (!active.current || !event.isFinal) return;
    const spoken = event.results.find(result => parseAddress(result.transcript)) ?? event.results[0];
    if (!spoken) {
      setError('Речь не распознана. Попробуйте ещё раз или введите адрес.');
      return;
    }
    setQuery(spoken.transcript);
    lookup(spoken.transcript, true);
  });

  async function listen() {
    if (voiceSession.current) {
      if (!starting) recognizer.stop();
      return;
    }
    voiceSession.current = true;
    ++speechId.current;
    setError('');
    setSpeechError('');
    setCell(null);
    setStarting(true);
    try {
      await Speech.stop().catch(() => {});
      if (!active.current) return;
      if (!recognizer.isRecognitionAvailable()) throw new Error('Служба распознавания речи недоступна на этом устройстве.');
      const permission = await recognizer.requestPermissionsAsync();
      if (!active.current) return;
      if (!permission.granted) throw new Error('Разрешите доступ к микрофону или введите адрес.');
      setListening(true);
      recognizer.start({ lang: 'ru-RU', interimResults: false, maxAlternatives: 3 });
    } catch (failure) {
      voiceSession.current = false;
      if (!active.current) return;
      setListening(false);
      setError(failure.message);
    } finally {
      if (active.current) setStarting(false);
    }
  }

  return (
    <Sheet title="Остатки голосом" onClose={close}>
      <Text style={ui.body}>Скажите «Остатки в ячейке А-1-1».</Text>
      <Button label={listening ? 'Завершить запись' : 'Включить микрофон'} busy={starting} disabled={loading} onPress={listen} />
      <TextInput
        accessibilityLabel="Адрес ячейки или голосовая команда"
        autoCapitalize="characters"
        autoCorrect={false}
        editable={!listening && !starting}
        placeholder="Например, A-1-1"
        placeholderTextColor={color.muted}
        style={ui.input}
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={() => { if (!starting && !listening && !loading && query.trim()) lookup(query); }}
      />
      <Button label="Показать остатки" variant="secondary" disabled={starting || listening || !query.trim()} busy={loading} onPress={() => lookup(query)} />
      <Message error>{error}</Message>
      {cell && (
        <View style={ui.panel} accessibilityLiveRegion="polite">
          <View style={ui.between}>
            <Text style={ui.section}>{cell.address}</Text>
            <Tag tone={cell.occupied ? 'green' : 'gray'}>{cell.occupied ? 'Занята' : 'Пустая'}</Tag>
          </View>
          {cell.stocks.length ? cell.stocks.map(stock => (
            <View style={ui.between} key={stock.product_id}>
              <Text style={[ui.body, ui.flex]}>{productLabel(stock)}</Text>
              <Text style={ui.strong}>{stock.quantity} шт.</Text>
            </View>
          )) : <Text style={ui.body}>В ячейке нет товаров.</Text>}
          <Button label="Озвучить остатки" variant="secondary" onPress={() => speak(cell)} />
          <Message error>{speechError}</Message>
        </View>
      )}
    </Sheet>
  );
}
