SET search_path TO clinic;

INSERT INTO accounts (id, email, password_hash, full_name, role, email_confirmed, is_logged_in, is_blocked, created_at, updated_at) VALUES
  ('44444444-4444-4444-8444-444444444403', 'owner@vet.example', '$2a$10$XIq1z.JiqQU/a6V7/NQE9uK5cIzff.sBg/goapSUbDiyA0Cn4wSiq', 'Иванова Анна Сергеевна', 'USER', true, false, false, '2026-11-01 09:00:00+03:00', '2026-11-01 09:00:00+03:00'),
  ('44444444-4444-4444-8444-444444444404', 'vet@vet.example', '$2a$10$htuTyQTFTsKhbUYWiGgTuOzbE5WSRIeI5XbbvvlOFsENV7FImVdCK', 'Петров Алексей Олегович', 'OPERATOR', true, false, false, '2026-11-01 09:00:00+03:00', '2026-11-01 09:00:00+03:00');

INSERT INTO accounts (id, email, password_hash, full_name, role, email_confirmed, is_logged_in, is_blocked, created_at, updated_at) VALUES
  ('44444444-4444-4444-8444-444444444405', 'admin@vet.example', '$2a$10$jxxnXMoYtad2OySkxE/2A.2ZrFgod67gO2Hw1.IAf3HS.e5o9pMbe', 'Кузнецова Мария Игоревна', 'ADMIN', true, false, false, '2026-11-01 09:00:00+03:00', '2026-11-01 09:00:00+03:00'),
  ('44444444-4444-4444-8444-444444444407', 'owner2@vet.example', '$2a$10$2.k5vz7LqWQJ8Yjt.z9R.udyza0lCE7Y.5r2QsNv.TPKmt/GRO5de', 'Смирнова Елена Викторовна', 'USER', true, false, false, '2026-11-01 09:15:00+03:00', '2026-11-01 09:15:00+03:00');

INSERT INTO species (id, name) VALUES
  (1, 'собака'),
  (2, 'кошка');

INSERT INTO breeds (id, name) VALUES
  (1, 'овчарка'),
  (2, 'домашняя короткошёрстная');

INSERT INTO species_breeds (id, species_id, breed_id) VALUES
  (1, 1, 1),
  (2, 2, 2),
  (3, 1, NULL),
  (4, 2, NULL);

INSERT INTO animals (id, owner_id, name, species_breed_id, birth_date, sex, notes, is_archived, created_at, updated_at) VALUES
  ('33333333-3333-4333-8333-333333333302', '44444444-4444-4444-8444-444444444403', 'Рекс', 1, '2020-04-15', 'MALE', NULL, false, '2026-11-02 10:00:00+03:00', '2026-11-02 10:00:00+03:00'),
  ('33333333-3333-4333-8333-333333333303', '44444444-4444-4444-8444-444444444407', 'Мурка', 2, '2022-08-03', NULL, NULL, false, '2026-11-02 10:05:00+03:00', '2026-11-02 10:05:00+03:00');

INSERT INTO visit_reasons (id, name) VALUES
  (1, 'Плановый осмотр'),
  (2, 'Вакцинация'),
  (3, 'Контрольный осмотр'),
  (4, 'Другое');

INSERT INTO visits (id, animal_id, operator_id, visit_date, reason_id, complaints, examination, diagnosis, prescriptions, recommendations, cost, is_paid, is_archived, created_at, updated_at) VALUES
  ('22222222-2222-4222-8222-222222222201', '33333333-3333-4333-8333-333333333302', '44444444-4444-4444-8444-444444444404', '2026-11-10 10:00:00+03:00', 1, NULL, 'Температура в норме', 'Здоров', NULL, 'Профилактический осмотр через год', 30.00, true, false, '2026-11-10 10:00:00+03:00', '2026-11-10 10:00:00+03:00'),
  ('22222222-2222-4222-8222-222222222202', '33333333-3333-4333-8333-333333333302', '44444444-4444-4444-8444-444444444404', '2026-11-12 11:30:00+03:00', 2, NULL, NULL, 'Вакцинация выполнена', NULL, NULL, 45.00, true, false, '2026-11-12 11:30:00+03:00', '2026-11-12 11:30:00+03:00'),
  ('22222222-2222-4222-8222-222222222203', '33333333-3333-4333-8333-333333333302', '44444444-4444-4444-8444-444444444404', '2026-11-20 09:00:00+03:00', 3, 'Периодическая хромота', NULL, 'Наблюдение', NULL, NULL, 25.00, false, true, '2026-11-20 09:00:00+03:00', '2026-11-20 09:00:00+03:00');
