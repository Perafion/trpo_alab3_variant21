import { owner } from './accounts.js';
import { fail, forbidden, invalid } from './middleware.js';

const cards = `SELECT a.id, owner_id AS "ownerId", a.name, s.name AS species, b.name AS breed,
  birth_date::text AS "birthDate", sex, notes, is_archived AS "isArchived"
  FROM animals a JOIN species_breeds sb ON sb.id=a.species_breed_id
  JOIN species s ON s.id=sb.species_id LEFT JOIN breeds b ON b.id=sb.breed_id`;

export async function card(db, user, id, lock = false) {
  const animal = await db.one(cards + ' WHERE a.id=$1' + (lock ? ' FOR UPDATE OF a' : ''), [id]);
  if (!animal) fail(404, 'ANIMAL_NOT_FOUND', 'Животное не найдено');
  if (user.role === 'USER' && animal.ownerId !== user.id) forbidden();
  return animal;
}

async function pairId(db, animal) {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Minsk' });
  if (animal.birthDate > today) invalid('birthDate', 'Дата рождения в будущем');
  const pair = await db.one(`SELECT sb.id FROM species_breeds sb
    JOIN species s ON s.id=sb.species_id LEFT JOIN breeds b ON b.id=sb.breed_id
    WHERE s.name=$1 AND b.name IS NOT DISTINCT FROM $2`, [animal.species, animal.breed]);
  if (!pair) invalid('species/breed', 'Неизвестный вид или недопустимая порода');
  return pair.id;
}

export function animals(db) {
  return {
    async listAnimals({ user }) {
      const ownerId = user.role === 'USER' ? user.id : null;
      const animals = await db.all(cards + ' WHERE $1::uuid IS NULL OR owner_id=$1 ORDER BY a.created_at, a.id', [ownerId]);
      return { animals };
    },

    getAnimal({ user, params }) {
      return card(db, user, params.animalId);
    },

    async createAnimal({ user, body }) {
      let ownerId = body.ownerId?.toLowerCase();
      if (user.role === 'USER') {
        if (ownerId && ownerId !== user.id) forbidden();
        ownerId = user.id;
      } else {
        if (!ownerId) invalid('ownerId', 'Укажите владельца');
        await owner(db, ownerId);
      }
      const pair = await pairId(db, body);
      const animal = await db.one(`INSERT INTO animals(owner_id, name, species_breed_id, birth_date, sex, notes)
        VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [ownerId, body.name, pair, body.birthDate, body.sex, body.notes]);
      return card(db, user, animal.id);
    },

    async editAnimal({ user, params, body }) {
      const current = await card(db, user, params.animalId, true);
      const animal = { ...current, ...body };
      const pair = await pairId(db, animal);
      await db.one(`UPDATE animals SET name=$2, species_breed_id=$3, birth_date=$4, sex=$5, notes=$6
        WHERE id=$1`, [animal.id, animal.name, pair, animal.birthDate, animal.sex, animal.notes]);
      return animal;
    },

    async archive({ user, params }) {
      const animal = await card(db, user, params.animalId);
      return db.one('UPDATE animals SET is_archived=true WHERE id=$1 RETURNING id, is_archived AS "isArchived"',
        [animal.id]);
    },
  };
}
