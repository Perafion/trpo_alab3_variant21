import { card } from './animals.js';
import { owner } from './accounts.js';
import { fail, forbidden, invalid } from './middleware.js';

const records = `SELECT v.id, animal_id AS "animalId", operator_id AS "operatorId",
  visit_date AS "visitDate", r.name AS reason, complaints, examination, diagnosis,
  prescriptions, recommendations, cost::float8, is_paid AS "isPaid", is_archived AS "isArchived"
  FROM visits v JOIN visit_reasons r ON r.id=v.reason_id`;

async function medicalFields(db, visit) {
  if (String(visit.cost).split('.')[1]?.length > 2) invalid('cost', 'Допустимы только копейки');
  if (new Date(visit.visitDate) > new Date()) invalid('visitDate', 'Приём ещё не состоялся');
  const reason = await db.one('SELECT id FROM visit_reasons WHERE name=$1', [visit.reason]);
  if (!reason) invalid('reason', 'Неизвестная причина обращения');
  return [visit.visitDate, reason.id, visit.complaints, visit.examination, visit.diagnosis,
    visit.prescriptions, visit.recommendations, visit.cost];
}

async function editable(db, user, id) {
  const visit = await db.one(records + ' WHERE v.id=$1 FOR UPDATE OF v', [id]);
  if (!visit) fail(404, 'VISIT_NOT_FOUND', 'Приём не найден');
  if (user.role === 'OPERATOR' && visit.operatorId !== user.id) forbidden();
  return visit;
}

export function visits(db) {
  return {
    async createVisit({ user, body }, reply) {
      let operatorId = user.id;
      if (user.role === 'ADMIN') {
        operatorId = body.operatorId;
        if (!operatorId) invalid('operatorId', 'Укажите оператора');
        if (!await db.one("SELECT id FROM accounts WHERE id=$1 AND role='OPERATOR'", [operatorId])) {
          fail(404, 'OPERATOR_NOT_FOUND', 'Оператор не найден');
        }
        reply.code(201);
      } else if (body.operatorId) {
        invalid('operatorId', 'Для оператора ID берётся из X-User-Id');
      }
      await card(db, user, body.animalId);
      const fields = await medicalFields(db, body);
      const visit = await db.one(`INSERT INTO visits(visit_date, reason_id, complaints, examination,
        diagnosis, prescriptions, recommendations, cost, animal_id, operator_id, is_paid)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [...fields, body.animalId, operatorId, body.isPaid ?? false]);
      return db.one(records + ' WHERE v.id=$1', [visit.id]);
    },

    async history({ user, params }) {
      const animal = await card(db, user, params.animalId);
      const visits = await db.all(records + ' WHERE animal_id=$1 ORDER BY visit_date DESC, v.id', [animal.id]);
      return { visits };
    },

    async editVisit({ user, params, body }) {
      const visit = await editable(db, user, params.visitId);
      const fields = await medicalFields(db, { ...visit, ...body });
      await db.one(`UPDATE visits SET visit_date=$1, reason_id=$2, complaints=$3, examination=$4,
        diagnosis=$5, prescriptions=$6, recommendations=$7, cost=$8 WHERE id=$9`, [...fields, visit.id]);
      return db.one(records + ' WHERE v.id=$1', [visit.id]);
    },

    async payment({ user, params, body }) {
      const visit = await editable(db, user, params.visitId);
      if (!body.isPaid && user.role !== 'ADMIN') forbidden();
      return db.one(`UPDATE visits SET is_paid=$2 WHERE id=$1
        RETURNING id AS "visitId", cost::float8, is_paid AS "isPaid"`, [visit.id, body.isPaid]);
    },

    async totals({ user, params }) {
      const ownerId = params.accountId.toLowerCase();
      if (user.role === 'USER' && ownerId !== user.id) forbidden();
      await owner(db, ownerId);
      const sums = await db.one(`SELECT coalesce(sum(cost),0)::float8 AS "totalCost",
        coalesce(sum(cost) FILTER (WHERE is_paid),0)::float8 AS "paidTotal",
        coalesce(sum(cost) FILTER (WHERE NOT is_paid),0)::float8 AS debt
        FROM visits v JOIN animals a ON a.id=v.animal_id WHERE owner_id=$1`, [ownerId]);
      return { ownerId, ...sums, currency: 'BYN' };
    },
  };
}
