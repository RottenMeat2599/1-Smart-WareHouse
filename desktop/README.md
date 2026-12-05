# 1С Smart Warehouse — рабочее место оператора

Десктопное приложение для Windows на Python и PySide6. Оператор видит занятые и пустые ячейки на 2D-карте, находит товар по названию или артикулу и создаёт задания на размещение, перемещение и отбор. Когда кладовщик подтверждает задание, карта и журнал обновляются в течение очередного двухсекундного опроса.

## Запуск в Windows

Откройте PowerShell в корне монорепозитория. Понадобится Python 3.13 x64.

```powershell
cd desktop
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe main.py
```

Адрес сервера по умолчанию — `http://localhost:8080`. Если бэкенд работает на другом компьютере, нажмите **Сервер…** и введите его адрес или передайте адрес при запуске. Замените IP и порт в примере на адрес сервера команды.

```powershell
.\.venv\Scripts\python.exe main.py --server http://192.168.1.42:8080
```

## Общий демонстрационный склад

Для совместной репетиции запустите Docker Desktop в режиме Linux-контейнеров. Команды из папки `desktop` поднимают бэкенд монорепозитория на порту 18080 с отдельным томом PostgreSQL. При первом запуске API загружает общий демонабор в пустую базу. При повторном запуске остатки, задания и журнал сохраняются. Чтобы начать с чистого склада, используйте новое имя проекта Compose вместо `wms-parity-demo`.

```powershell
$env:APP_PORT = '18080'
$env:DATABASE_URL = 'postgres://warehouse:warehouse@db:5432/warehouse?sslmode=disable'
$env:SEED_DEMO = 'true'
docker compose -p wms-parity-demo -f ..\backend\compose.yaml up --build -d --wait
Invoke-RestMethod http://localhost:18080/health
.\.venv\Scripts\python.exe main.py --server http://localhost:18080
```

Ответ `status = ok` означает, что склад готов. В [мобильном клиенте](../mobile/README.md) укажите `EXPO_PUBLIC_WMS_API_URL=http://<IP-компьютера>:18080/api/v1` перед сборкой. Телефон и компьютер должны видеть друг друга в локальной сети. При запуске на телефоне проверьте статус «Подключено», затем сравните последние ячейки обеих зон, `A-1-20` и `B-1-20`. На каждой карте должно быть 40 ячеек.

## Сценарий показа

На свежем демонстрационном складе найдите товар по артикулу `SKU-0001` («Вода питьевая») и по очереди создайте три задания. Разместите 10 единиц в `A-1-1`, переместите 4 из `A-1-1` в `A-1-2` и отберите 3 из `A-1-2`. После каждого задания дождитесь подтверждения на телефоне и сверяйте карту в обоих клиентах. Ожидаемые остатки по двум адресам — **10 / 0**, **6 / 4**, **6 / 1**. При отборе используйте этикетку `SKU-0001` (EAN-13 `2000000000015`). В журнале каждого клиента появятся три операции.

## Сборка EXE

Из папки `desktop` в подготовленном окружении выполните команды ниже. Готовый файл появится в `dist\SmartWarehouse.exe`.

```powershell
.\.venv\Scripts\python.exe -m pip install pyinstaller
.\.venv\Scripts\python.exe -m PyInstaller --onefile --windowed --name SmartWarehouse --icon warehouse.ico --add-data "warehouse.ico;." --copy-metadata PySide6-Essentials --copy-metadata shiboken6 main.py
```
