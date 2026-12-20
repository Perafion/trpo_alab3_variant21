# Ветеринарная клиника · ТРПО, вариант 21

## Лабораторная № 4

Нужны Node.js 24 и PostgreSQL 17 либо совместимые версии. Из корня проекта в Bash выполните команды ниже. У роли PostgreSQL должны быть права на создание базы. Замените логин и пароль своими значениями.

```bash
npm ci
export DATABASE_URL='postgresql://postgres:password@localhost:5432/vet_clinic'
psql "${DATABASE_URL%/*}/postgres" -v ON_ERROR_STOP=1 -f sql/01_database.sql
psql "$DATABASE_URL" -1 -v ON_ERROR_STOP=1 -f sql/02_schema.sql -f sql/03_seed.sql
npm start
```

SQL выполняется один раз на новой базе. При следующем запуске достаточно задать `DATABASE_URL` и выполнить `npm start`.

Откройте [Swagger UI](http://127.0.0.1:3333/docs/). Выберите `POST /api/v1/auth/login`, нажмите **Try it out**, передайте JSON и нажмите **Execute**.

```json
{"email":"owner@vet.example","password":"User12345!"}
```

Скопируйте `data.id` в **Authorize**. Swagger передаст UUID в заголовке `X-User-Id`. Завершайте сеанс через `POST /api/v1/auth/logout`. После регистрации нужно подтвердить email через `POST /api/v1/auth/confirm-email`, иначе вход невозможен.

| Роль | Email | Учебный пароль |
| --- | --- | --- |
| ADMIN | admin@vet.example | AdminTest2026! |
| OPERATOR | vet@vet.example | VetTest2026! |
| USER | owner@vet.example | User12345! |
| USER | owner2@vet.example | OwnerTwo2026! |

По ТЗ учебный сервер доверяет UUID вошедшей записи и позволяет заменить пароль по подтверждённому email без кода. Используйте только вымышленные данные. Лимит API составляет 100 запросов за минуту на IP в рамках процесса.

У первого владельца `GET /api/v1/account/44444444-4444-4444-8444-444444444403/services-totals` возвращает общую стоимость 100 BYN, оплату 75 BYN и долг 25 BYN. У второго владельца все суммы нулевые.

Виды и породы для карточек — собака (овчарка) и кошка (домашняя короткошёрстная). Для каждого вида можно передать `breed: null`. Причины обращения — Плановый осмотр, Вакцинация, Контрольный осмотр, Другое.

### Проверка

```bash
npm run docs
TEST_DATABASE_URL="$DATABASE_URL" npm test
```

Первая команда обновляет [openapi.yaml](openapi.yaml). Вторая создаёт временную схему со своими данными и удаляет её после тестов. Без `TEST_DATABASE_URL` проверки с PostgreSQL пропускаются. [Отчёт № 4](reports/lab4.docx).

## Лабораторная № 3


```
node --version
npm start
```

Сервер слушает `127.0.0.1:3333`. В другом терминале:

```
curl -i -X POST http://127.0.0.1:3333/api/v1/matrix/boundary-sum \
  -H 'Content-Type: application/json' \
  -d '{"matrix":[[1,2,3],[4,5,6],[7,8,9]]}'
```

Ответ: HTTP 200, `{"data":{"sum":40}}`. На сервере: `Boundary sum: 40`.

Отрицательный пример:

```
curl -i -X POST http://127.0.0.1:3333/api/v1/matrix/boundary-sum \
  -H 'Content-Type: application/json' \
  -d '{"matrix":[[1,2,3],[4,5,6]]}'
```

Ответ: HTTP 400. Допускаются конечные числа, матрица от 1×1 до 100×100, тело до 512 КиБ. Числа обрабатываются стандартным типом JavaScript Number.

### Тестирование

```
npm test
```

17 HTTP-тестов, включая граничные и отрицательные сценарии. `test-results.txt` содержит протокол фактического прогона на Node.js 22.16.0.
