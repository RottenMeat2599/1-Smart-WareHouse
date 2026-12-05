# 1С Smart Warehouse — рабочее место оператора

Десктопное приложение для Windows на Python и PySide6. Оператор видит занятые и пустые ячейки на 2D-карте, находит товар по части названия и создаёт задания на размещение, перемещение и отбор. Когда кладовщик подтверждает задание, карта и журнал обновляются в течение очередного двухсекундного опроса.

## Запуск в Windows

Откройте PowerShell в корне этого репозитория. Понадобится Python 3.13 x64.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe main.py
```

Адрес сервера по умолчанию — `http://localhost:8080`. Если бэкенд работает на другом компьютере, нажмите **Сервер…** и введите его адрес или передайте адрес при запуске. Замените IP и порт в примере на адрес сервера команды.

```powershell
.\.venv\Scripts\python.exe main.py --server http://192.168.1.42:8080
```

## Отдельный демонстрационный склад

Для локальной репетиции запустите Docker Desktop в режиме Linux-контейнеров. Команды ниже скачивают бэкенд команды в соседнюю папку и поднимают API на порту 18080 с отдельным томом PostgreSQL. При первой сборке нужны Git и доступ в интернет.

```powershell
if (!(Test-Path ..\wms-backend\compose.yaml)) {
    git clone https://github.com/sheltdoumear/wms-backend.git ..\wms-backend
}
$env:APP_PORT = '18080'
$env:DATABASE_URL = 'postgres://warehouse:warehouse@db:5432/warehouse?sslmode=disable'
$env:SEED_DEMO = 'true'
docker compose -p wms-operator-demo -f ..\wms-backend\compose.yaml up --build -d --wait
Invoke-RestMethod http://localhost:18080/health
.\.venv\Scripts\python.exe main.py --server http://localhost:18080
```

Ответ `status = ok` означает, что склад готов. Для совместного показа укажите в мобильном клиенте `http://<IP-компьютера>:18080/api/v1`. Телефон и компьютер должны видеть друг друга в локальной сети.

## Сценарий показа

На свежем демонстрационном складе найдите «Подшипник 6204». Назначьте размещение 10 единиц в A-1-1, перемещение 4 единиц из A-1-1 в A-1-2 и отбор 3 единиц из A-1-2. После каждого подтверждения кладовщиком сверяйте карту. Ожидаемые остатки по двум адресам — **10 / 0**, **6 / 4**, **6 / 1**. В журнале появятся три операции.

## Сборка EXE

Из корня проекта в подготовленном окружении выполните команды ниже. Готовый файл появится в `dist\SmartWarehouse.exe`.

```powershell
.\.venv\Scripts\python.exe -m pip install pyinstaller
.\.venv\Scripts\python.exe -m PyInstaller --onefile --windowed --name SmartWarehouse --icon warehouse.ico --add-data "warehouse.ico;." --copy-metadata PySide6-Essentials --copy-metadata shiboken6 main.py
```
