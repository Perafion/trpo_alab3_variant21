import bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';
import { fail, forbidden, invalid } from './middleware.js';

const basic = 'id, email, full_name AS "fullName", role';
const fields = basic + ', email_confirmed AS "emailConfirmed", is_blocked AS "isBlocked"';

// bcrypt учитывает только 72 байта. Сохраняем различия длинных паролей.
function passwordInput(password) {
  if (Buffer.byteLength(password) <= 72 && !password.startsWith("sha384:")) return password;
  return "sha384:" + createHash('sha384').update(password).digest('base64');
}

function accountMissing() {
  fail(404, 'ACCOUNT_NOT_FOUND', 'Учётная запись не найдена');
}

function unconfirmed() {
  fail(403, 'EMAIL_NOT_CONFIRMED', 'Подтвердите email');
}

export async function owner(db, id) {
  const account = await db.one(`SELECT ${fields} FROM accounts WHERE id=$1 AND role='USER'`, [id]);
  if (!account) fail(404, 'OWNER_NOT_FOUND', 'Владелец не найден');
  return account;
}

export function accounts(db) {
  async function create(body, role) {
    const hash = await bcrypt.hash(passwordInput(body.password), 10);
    return db.one(`INSERT INTO accounts(email, full_name, password_hash, role, email_confirmed)
      VALUES ($1,$2,$3,$4,$5) RETURNING ${fields}`,
    [body.email.toLowerCase(), body.fullName, hash, role, role === 'OPERATOR']);
  }

  return {
    async register({ body }) {
      const account = await create(body, 'USER');
      return { accountId: account.id, email: account.email };
    },

    async confirm({ body }) {
      const email = body.email.toLowerCase();
      const updated = await db.one(`UPDATE accounts SET email_confirmed=true
        WHERE email=$1 AND NOT email_confirmed RETURNING id`, [email]);
      if (!updated) {
        if (!await db.one('SELECT id FROM accounts WHERE email=$1', [email])) accountMissing();
        fail(409, 'EMAIL_ALREADY_CONFIRMED', 'Email уже подтверждён');
      }
      return { emailConfirmed: true };
    },

    async login({ body }) {
      const account = await db.one('SELECT * FROM accounts WHERE email=$1', [body.email.toLowerCase()]);
      if (!account || !await bcrypt.compare(passwordInput(body.password), account.password_hash)) {
        fail(401, 'INVALID_CREDENTIALS', 'Неверный email или пароль');
      }
      if (!account.email_confirmed) unconfirmed();
      if (account.is_blocked) fail(403, 'ACCOUNT_BLOCKED', 'Учётная запись заблокирована');
      const result = await db.one(`UPDATE accounts SET is_logged_in=true
        WHERE id=$1 AND NOT is_blocked AND password_hash=$2 AND email=$3 RETURNING ${basic}`,
      [account.id, account.password_hash, account.email]);
      if (!result) fail(401, 'INVALID_CREDENTIALS', 'Повторите вход');
      return result;
    },

    async reset({ body }) {
      const email = body.email.toLowerCase();
      const account = await db.one('SELECT email_confirmed FROM accounts WHERE email=$1', [email]);
      if (!account) accountMissing();
      if (!account.email_confirmed) unconfirmed();
      const hash = await bcrypt.hash(passwordInput(body.newPassword), 10);
      await db.one('UPDATE accounts SET password_hash=$1, is_logged_in=false WHERE email=$2', [hash, email]);
      return { passwordChanged: true };
    },

    async logout({ user }) {
      await db.one('UPDATE accounts SET is_logged_in=false WHERE id=$1', [user.id]);
      return { loggedOut: true };
    },

    profile({ user }) {
      return db.one(`SELECT ${basic}, email_confirmed AS "emailConfirmed",
        ARRAY(SELECT id FROM animals WHERE owner_id=$1 ORDER BY created_at) AS "animalIds"
        FROM accounts WHERE id=$1`, [user.id]);
    },

    rename({ user, body }) {
      return db.one('UPDATE accounts SET full_name=$2 WHERE id=$1 RETURNING id, full_name AS "fullName"',
        [user.id, body.fullName]);
    },

    async listAccounts({ user, query }) {
      const role = query.role ?? 'USER';
      if (role === 'OPERATOR' && user.role !== 'ADMIN') forbidden();
      const accounts = await db.all(`SELECT ${fields} FROM accounts WHERE role=$1 ORDER BY created_at, id`, [role]);
      return { accounts };
    },

    getOwner({ params }) {
      return owner(db, params.accountId);
    },

    async editAccount({ params, body }) {
      const id = params.accountId;
      const target = await db.one("SELECT role FROM accounts WHERE id=$1 AND role IN ('USER','OPERATOR')", [id]);
      if (!target) accountMissing();
      if (target.role === 'USER' && body.email) invalid('email', 'Владельцу можно изменить только ФИО');
      return db.one(`UPDATE accounts SET full_name=coalesce($2, full_name),
        email=coalesce($3, email), email_confirmed=email_confirmed OR $3 IS NOT NULL,
        is_logged_in=is_logged_in AND ($3 IS NULL OR email=$3)
        WHERE id=$1 RETURNING ${fields}`, [id, body.fullName, body.email?.toLowerCase()]);
    },

    createOperator({ body }) {
      return create(body, 'OPERATOR');
    },

    async block({ params }) {
      const result = await db.one(`UPDATE accounts SET is_blocked=true, is_logged_in=false
        WHERE id=$1 AND role='OPERATOR' RETURNING id, is_blocked AS "isBlocked"`, [params.accountId]);
      if (!result) fail(404, 'OPERATOR_NOT_FOUND', 'Оператор не найден');
      return result;
    },
  };
}
