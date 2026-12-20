import Fastify from 'fastify';
import swagger from '@fastify/swagger';
import swaggerUI from '@fastify/swagger-ui';
import { pathToFileURL } from 'node:url';
import { boundarySum } from './matrix.js';
import { database, transaction } from './clinic/database.js';
import { authorize, handleError, invalid, limitRequests } from './clinic/middleware.js';
import { routes } from './clinic/routes.js';
import { inputs, outputs, object, queryRole, uuid, errorSchema } from './clinic/schemas.js';
import { accounts } from './clinic/accounts.js';
import { animals } from './clinic/animals.js';
import { visits } from './clinic/visits.js';

const commonErrors = {
  413: 'VALIDATION_ERROR — тело больше 512 КиБ',
  415: 'VALIDATION_ERROR — требуется application/json',
  429: 'TOO_MANY_REQUESTS — превышен лимит запросов',
  500: 'INTERNAL_ERROR — ошибка сервера',
};

function schemaFor({ name, path, roles, summary, description, responses }) {
  const guest = roles.includes('GUEST');
  const schema = {
    summary, description, operationId: name, tags: [path.split('/')[1]],
    security: guest ? [] : [{ userId: [] }],
    response: {},
  };
  if (inputs[name]) schema.body = inputs[name];
  if (name === 'listAccounts') schema.querystring = queryRole;
  const param = path.match(/:(\w+)/)?.[1];
  if (param) schema.params = object({ [param]: uuid('Идентификатор записи') });
  const statuses = { ...responses, ...commonErrors };
  if (!guest && !statuses[403]) statuses[403] = 'ACCOUNT_BLOCKED — учётная запись заблокирована';
  for (const [status, description] of Object.entries(statuses)) {
    const body = status < 300 ? object({ data: outputs[name] }) : { $ref: 'ApiError#' };
    schema.response[status] = { description, ...body };
  }
  return schema;
}

function matrixRoute(app) {
  const url = '/api/v1/matrix/boundary-sum';
  const row = { type: 'array', minItems: 1, maxItems: 100, items: { type: 'number' } };
  const matrix = { ...row, items: row, description: 'Квадратная матрица от 1×1 до 100×100' };
  const response = {
    200: object({ data: object({ sum: { type: 'number', description: 'Сумма по контуру' } }) }),
  };
  for (const [status, description] of Object.entries({ ...commonErrors, 400: 'VALIDATION_ERROR — неверная матрица', 405: 'Разрешён только POST' })) {
    response[status] = { description, $ref: 'ApiError#' };
  }
  app.post(url, { schema: { summary: 'Сумма по контуру', body: object({ matrix }), response } }, async request => {
    try {
      const sum = boundarySum(request.body.matrix);
      console.log('Boundary sum:', sum);
      return { data: { sum } };
    } catch (error) {
      invalid('matrix', error.message);
    }
  });
}

export function createApp({ pool = database(), limit = 100 } = {}) {
  const app = Fastify({
    bodyLimit: 524288,
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false, multipleOfPrecision: 6 } },
  });
  app.register(swagger, { openapi: {
    info: {
      title: 'Ветеринарная клиника', version: '1.0.0',
      description: 'JSON, UTF-8. Выполните вход и вставьте data.id в Authorize. Для гостевых методов заголовок X-User-Id не нужен.',
    },
    components: { securitySchemes: {
      userId: { type: 'apiKey', in: 'header', name: 'X-User-Id', description: 'UUID вошедшей учётной записи' },
    } },
  } });
  app.register(swaggerUI, { routePrefix: '/docs' });
  app.addHook('onClose', async () => pool.end());
  app.register(async api => {
    api.addSchema({ $id: 'ApiError', ...errorSchema });
    api.setErrorHandler(handleError);
    api.decorateRequest('user', null);
    api.addHook('onRequest', limitRequests(limit));
    api.addHook('preParsing', async request => {
      if (request.headers['content-type'] && request.headers['content-type'].split(';')[0].trim().toLowerCase() !== 'application/json') {
        const error = new Error('Use application/json');
        error.statusCode = 415;
        throw error;
      }
    });
    matrixRoute(api);
    for (const route of routes) {
      api.route({
        method: route.method, url: '/api/v1' + route.path, schema: schemaFor(route),
        preValidation: authorize(pool, route.roles),
        handler: async (request, reply) => transaction(pool, async db => {
          const handlers = { ...accounts(db), ...animals(db), ...visits(db) };
          reply.code(route.responses[200] ? 200 : 201);
          const data = await handlers[route.name](request, reply);
          return { data };
        }),
      });
    }
  });
  app.setNotFoundHandler((request, reply) => {
    if (request.url.split('?')[0] === '/api/v1/matrix/boundary-sum') {
      return reply.header('Allow', 'POST').code(405).send({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Use POST', details: [] } });
    }
    reply.code(404).send({ error: 'Endpoint not found' });
  });
  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const address = await createApp().listen({ host: process.env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? 3333) });
  console.log('Server:', address);
}
