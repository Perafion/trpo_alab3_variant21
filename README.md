## Запуск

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

## Тестирование

```
npm test
```

17 HTTP-тестов, включая граничные и отрицательные сценарии. `test-results.txt` содержит протокол фактического прогона на Node.js 22.16.0.

