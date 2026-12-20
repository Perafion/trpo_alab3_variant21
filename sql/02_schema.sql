CREATE SCHEMA clinic;
SET search_path TO clinic;

CREATE TABLE accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email varchar(320) UNIQUE NOT NULL CHECK (email = lower(email)),
  password_hash varchar(60) NOT NULL,
  full_name varchar(200) NOT NULL CHECK (trim(full_name) <> ''),
  role varchar(16) NOT NULL CHECK (role IN ('USER','OPERATOR','ADMIN')),
  email_confirmed boolean NOT NULL DEFAULT false,
  is_logged_in boolean NOT NULL DEFAULT false,
  is_blocked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE species (
  id integer PRIMARY KEY,
  name varchar(50) UNIQUE NOT NULL CHECK (trim(name) <> '')
);

CREATE TABLE breeds (
  id integer PRIMARY KEY,
  name varchar(100) UNIQUE NOT NULL CHECK (trim(name) <> '')
);

CREATE TABLE species_breeds (
  id integer PRIMARY KEY,
  species_id integer NOT NULL REFERENCES species,
  breed_id integer REFERENCES breeds,
  UNIQUE (species_id, breed_id)
);
CREATE UNIQUE INDEX one_unspecified_breed ON species_breeds(species_id) WHERE breed_id IS NULL;

CREATE TABLE animals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES accounts,
  name varchar(100) NOT NULL CHECK (trim(name) <> ''),
  species_breed_id integer NOT NULL REFERENCES species_breeds,
  birth_date date CHECK (birth_date <= (now() AT TIME ZONE 'Europe/Minsk')::date),
  sex varchar(6) CHECK (sex IN ('MALE','FEMALE')),
  notes varchar(1000),
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX animals_owner ON animals(owner_id);

CREATE TABLE visit_reasons (
  id integer PRIMARY KEY,
  name varchar(100) UNIQUE NOT NULL CHECK (trim(name) <> '')
);

CREATE TABLE visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  animal_id uuid NOT NULL REFERENCES animals,
  operator_id uuid NOT NULL REFERENCES accounts,
  visit_date timestamptz NOT NULL CHECK (visit_date <= clock_timestamp()),
  reason_id integer NOT NULL REFERENCES visit_reasons,
  complaints varchar(500),
  examination varchar(1000),
  diagnosis varchar(500),
  prescriptions varchar(1000),
  recommendations varchar(1000),
  cost numeric(10,2) NOT NULL CHECK (cost > 0 AND cost <> 'NaN'),
  is_paid boolean NOT NULL DEFAULT false,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX visits_history ON visits(animal_id, visit_date DESC);

CREATE FUNCTION stamp_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = clock_timestamp();
  RETURN NEW;
END $$;
CREATE TRIGGER stamp BEFORE UPDATE ON accounts FOR EACH ROW EXECUTE FUNCTION stamp_update();
CREATE TRIGGER stamp BEFORE UPDATE ON animals FOR EACH ROW EXECUTE FUNCTION stamp_update();
CREATE TRIGGER stamp BEFORE UPDATE ON visits FOR EACH ROW EXECUTE FUNCTION stamp_update();

CREATE FUNCTION check_roles() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'animals' THEN
    IF NOT EXISTS (SELECT FROM clinic.accounts WHERE id = NEW.owner_id AND role = 'USER') THEN
      RAISE EXCEPTION 'Expected USER';
    END IF;
  ELSIF NOT EXISTS (SELECT FROM clinic.accounts WHERE id = NEW.operator_id AND role = 'OPERATOR') THEN
    RAISE EXCEPTION 'Expected OPERATOR';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER owner_role BEFORE INSERT OR UPDATE OF owner_id ON animals
  FOR EACH ROW EXECUTE FUNCTION check_roles();
CREATE TRIGGER operator_role BEFORE INSERT OR UPDATE OF operator_id ON visits
  FOR EACH ROW EXECUTE FUNCTION check_roles();
