export function fail(statusCode, code, message, details = []) {
  throw Object.assign(new Error(message), { statusCode, code, details });
}

export function invalid(field, message) {
  fail(400, 'VALIDATION_ERROR', 'Переданные данные не прошли проверку', [{ field, message }]);
}

export function forbidden() {
  fail(403, 'FORBIDDEN', 'Нет доступа к этой операции');
}

export function handleError(error, request, reply) {
  let { statusCode, code, message, details } = error;
  if (['22007', '22008', '22021', '23514'].includes(code)) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Некорректное значение поля';
    details = [{ field: 'body', message }];
  } else if (code === '23505') {
    statusCode = 409;
    code = 'EMAIL_ALREADY_EXISTS';
    message = 'Email уже занят';
  } else if (error.validation) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Переданные данные не прошли проверку';
    details = error.validation.map(item => ({
      field: item.params.missingProperty || item.params.additionalProperty ||
        item.instancePath.slice(1) || error.validationContext,
      message: item.message,
    }));
  } else if (statusCode < 500 && !details) {
    code = 'VALIDATION_ERROR';
    details = [{ field: 'body', message }];
  } else if (!statusCode || statusCode >= 500) {
    request.log.error(error);
    statusCode = 500;
    code = 'INTERNAL_ERROR';
    message = 'Ошибка сервера';
  }
  reply.code(statusCode).send({ error: { code, message, details: details ?? [] } });
}

export function limitRequests(max) {
  const counts = new Map();
  let end = Date.now() + 60000;
  return async function rateLimit(request, reply) {
    const now = Date.now();
    if (now >= end) {
      counts.clear();
      end = now + 60000;
    }
    const count = (counts.get(request.ip) ?? 0) + 1;
    counts.set(request.ip, count);
    if (count > max) {
      reply.header('Retry-After', Math.ceil((end - now) / 1000));
      fail(429, 'TOO_MANY_REQUESTS', 'Слишком много запросов');
    }
  };
}

export function authorize(pool, roles) {
  return async function checkAccess(request) {
    const id = request.headers['x-user-id'];
    let user;
    if (/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) {
      const result = await pool.query('SELECT id, role, is_logged_in, is_blocked FROM accounts WHERE id=$1', [id]);
      user = result.rows[0];
    }
    if (roles.includes('GUEST')) {
      if (user?.is_logged_in) fail(403, 'ALREADY_AUTHENTICATED', 'Вход уже выполнен');
      return;
    }
    if (user?.is_blocked) fail(403, 'ACCOUNT_BLOCKED', 'Учётная запись заблокирована');
    if (!user?.is_logged_in) fail(401, 'UNAUTHORIZED', 'Выполните вход');
    if (!roles.includes(user.role)) forbidden();
    request.user = user;
  };
}
