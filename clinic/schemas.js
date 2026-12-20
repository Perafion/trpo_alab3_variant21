export function object(properties, required = Object.keys(properties)) {
  const schema = { type: 'object', properties, additionalProperties: false };
  if (required.length) schema.required = required;
  return schema;
}

const string = (description, maxLength) => ({ type: 'string', description, maxLength, minLength: 1, pattern: '\\S' });
const flag = description => ({ type: 'boolean', description });
const note = (description, maxLength) => ({ type: 'string', description, maxLength, nullable: true });
const list = (description, items) => ({ type: 'array', description, items });
const patch = properties => ({ ...object(properties, []), minProperties: 1 });
export const uuid = description => ({ type: 'string', format: 'uuid', description, maxLength: 36 });

const id = uuid('Идентификатор записи');
const accountId = uuid('Учётная запись');
const ownerId = uuid('Владелец. При создании животного обязателен для сотрудников');
const animalId = uuid('Животное');
const operatorId = uuid('Оператор. При создании приёма передаёт только ADMIN');
const email = { type: 'string', format: 'email', maxLength: 320, pattern: '@[^@]+\\.', description: 'Email учётной записи' };
const password = { ...string('Пароль с буквой и цифрой', 128), minLength: 8, pattern: '^(?=[\\s\\S]*\\p{L})(?=[\\s\\S]*[0-9])' };
const fullName = string('ФИО', 200);
const role = { type: 'string', description: 'Роль', enum: ['USER','OPERATOR','ADMIN'] };
const emailConfirmed = flag('Email подтверждён');
const isBlocked = flag('Учётная запись заблокирована');
const isArchived = flag('Запись в архиве');
const isPaid = flag('Оплачена полная стоимость. Снять отметку может только ADMIN');
const basic = { id, email, fullName, role };
const account = object({ ...basic, emailConfirmed, isBlocked });

const animalFields = {
  name: string('Кличка', 100),
  species: string('Вид из справочника', 50),
  breed: { ...string('Порода, допустимая для вида', 100), nullable: true },
  birthDate: { type: 'string', format: 'date', nullable: true, description: 'Дата рождения не позже сегодняшней' },
  sex: { type: 'string', enum: ['MALE','FEMALE',null], nullable: true, description: 'Пол' },
  notes: note('Особенности животного', 1000),
};
const animal = object({ id, ownerId, ...animalFields, isArchived });
const cost = { type: 'number', minimum: 0.01, maximum: 99999999.99, multipleOf: 0.01, description: 'Стоимость в BYN' };
const visitFields = {
  visitDate: { type: 'string', format: 'date-time', pattern: '^[0-9-]+T[0-9:.]+(Z|[+-][0-9]{2}:[0-9]{2})$', description: 'Момент приёма со смещением, не в будущем' },
  reason: string('Название причины из справочника', 100),
  complaints: note('Жалобы', 500),
  examination: note('Результаты осмотра', 1000),
  diagnosis: note('Диагноз', 500),
  prescriptions: note('Назначения', 1000),
  recommendations: note('Рекомендации', 1000),
  cost,
};
const visit = object({ id, animalId, operatorId, ...visitFields, isPaid, isArchived });

export const queryRole = object({ role: { ...role, enum: ['USER','OPERATOR'], default: 'USER' } }, []);

export const inputs = {
  register: object({ email, password, fullName }),
  confirm: object({ email }),
  login: object({ email, password: string('Пароль', 128) }),
  reset: object({ email, newPassword: password }),
  rename: object({ fullName }),
  editAccount: patch({ fullName, email }),
  createOperator: object({ email, password, fullName, role: { ...role, enum: ['OPERATOR'] } }),
  createAnimal: object({ ownerId, ...animalFields }, ['name','species']),
  editAnimal: patch(animalFields),
  createVisit: object({ animalId, operatorId, ...visitFields, isPaid }, ['animalId','visitDate','reason','cost']),
  editVisit: patch(visitFields),
  payment: object({ isPaid }),
};

export const outputs = {
  register: object({ accountId, email }),
  confirm: object({ emailConfirmed }),
  login: object(basic),
  reset: object({ passwordChanged: flag('Пароль изменён') }),
  logout: object({ loggedOut: flag('Выход выполнен') }),
  profile: object({ ...basic, emailConfirmed, animalIds: list('Животные владельца', animalId) }),
  rename: object({ id, fullName }),
  listAccounts: object({ accounts: list('Учётные записи выбранной роли', account) }),
  getOwner: account,
  editAccount: account,
  createOperator: account,
  block: object({ id, isBlocked }),
  listAnimals: object({ animals: list('Карточки животных', animal) }),
  getAnimal: animal,
  createAnimal: animal,
  editAnimal: animal,
  archive: object({ id, isArchived }),
  history: object({ visits: list('Приёмы от новых к старым', visit) }),
  createVisit: visit,
  editVisit: visit,
  payment: object({ visitId: uuid('Приём'), cost, isPaid }),
  totals: object({
    ownerId,
    totalCost: { type: 'number', description: 'Общая стоимость' },
    paidTotal: { type: 'number', description: 'Выручка' },
    debt: { type: 'number', description: 'Долг' },
    currency: { type: 'string', enum: ['BYN'], description: 'Валюта' },
  }),
};

export const errorSchema = object({ error: object({
  code: string('Код ошибки', 100),
  message: string('Сообщение', 1000),
  details: list('Ошибки полей', object({ field: string('Поле', 200), message: string('Причина', 1000) })),
}) });
