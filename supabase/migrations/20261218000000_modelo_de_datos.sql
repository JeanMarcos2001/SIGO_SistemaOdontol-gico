-- SIGO · Modelo de datos (equivale 1:1 a src/types.ts)
-- Convenciones: tablas en plural y snake_case, PK uuid, dinero en numeric(10,2).
-- Las fechas y horas de citas son "hora local de la clínica" (timestamp sin zona),
-- igual que el formato 'YYYY-MM-DDTHH:mm' que usa hoy la aplicación.

create extension if not exists btree_gist with schema extensions;

-- ───────── Tipos enumerados ─────────
create type rol_usuario        as enum ('admin', 'recepcion', 'odontologo', 'finanzas', 'paciente');
create type tipo_documento     as enum ('DNI', 'CE', 'Pasaporte');
create type especialidad       as enum ('Odontología General', 'Ortodoncia', 'Endodoncia', 'Odontopediatría');
create type estado_cita        as enum ('Programada', 'Asistió', 'No asistió', 'Cancelada', 'Perdida');
create type estado_tratamiento as enum ('Pendiente', 'En proceso', 'Finalizado');
create type estado_diente      as enum ('Sano', 'Caries', 'Restauración', 'Endodoncia', 'Corona', 'Extracción');
create type metodo_pago        as enum ('Efectivo', 'Tarjeta', 'Transferencia');
create type canal_recordatorio as enum ('WhatsApp', 'Correo');
-- Postgres no trae rango de horas; se define para impedir turnos que se crucen
create type rango_hora as range (subtype = time);

-- ───────── Catálogos y personas ─────────
create table servicios (
  id      uuid primary key default gen_random_uuid(),
  nombre  text not null unique,
  tarifa  numeric(10,2) not null check (tarifa >= 0)
);

create table odontologos (
  id            uuid primary key default gen_random_uuid(),
  nombre        text not null,
  cmp           text not null unique,
  especialidad  especialidad not null,
  telefono      text not null default '',
  activo        boolean not null default true
);

create table pacientes (
  id                 uuid primary key default gen_random_uuid(),
  tipo_doc           tipo_documento not null,
  doc                text not null,
  nombres            text not null,
  apellidos          text not null,
  nacimiento         date not null check (nacimiento <= current_date),
  telefono           text not null,
  email              text not null,
  direccion          text not null default '',
  emergencia_nombre  text not null default '',
  emergencia_tel     text not null default '',
  -- antecedentes (1:1 con el paciente)
  alergias           text not null default '',
  enfermedades       text not null default '',
  medicacion         text not null default '',
  unique (tipo_doc, doc)
);

-- Usuarios del sistema: cuelgan de Supabase Auth (auth.users)
create table perfiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  nombre         text not null,
  email          text not null unique,
  rol            rol_usuario not null,
  activo         boolean not null default true,
  odontologo_id  uuid unique references odontologos (id),
  paciente_id    uuid unique references pacientes (id),
  check (rol <> 'odontologo' or odontologo_id is not null),
  check (rol <> 'paciente'   or paciente_id   is not null)
);

-- ───────── Agenda ─────────
-- dia: 0 = domingo … 6 = sábado (igual que Date.getDay())
create table horarios (
  id             uuid primary key default gen_random_uuid(),
  odontologo_id  uuid not null references odontologos (id) on delete cascade,
  dia            smallint not null check (dia between 0 and 6),
  inicio         time not null,
  fin            time not null,
  check (inicio < fin),
  -- un odontólogo no puede tener turnos cruzados el mismo día
  exclude using gist (odontologo_id with =, dia with =, rango_hora(inicio, fin) with &&)
);

create table citas (
  id             uuid primary key default gen_random_uuid(),
  paciente_id    uuid not null references pacientes (id),
  odontologo_id  uuid not null references odontologos (id),
  inicio         timestamp not null,
  duracion       integer not null default 30 check (duracion > 0),
  fin            timestamp generated always as (inicio + make_interval(mins => duracion)) stored,
  estado         estado_cita not null default 'Programada',
  motivo         text not null default '',
  -- el odontólogo no puede tener dos citas que se superpongan (salvo las canceladas con anticipación)
  exclude using gist (odontologo_id with =, tsrange(inicio, fin) with &&) where (estado <> 'Cancelada'),
  -- el paciente tampoco puede estar en dos citas a la vez
  exclude using gist (paciente_id with =, tsrange(inicio, fin) with &&) where (estado in ('Programada', 'Asistió'))
);

create table recordatorios (
  id        uuid primary key default gen_random_uuid(),
  cita_id   uuid not null references citas (id) on delete cascade,
  enviado   timestamptz not null default now(),
  canal     canal_recordatorio not null default 'WhatsApp'
);

-- ───────── Gestión clínica ─────────
create table atenciones (
  id             uuid primary key default gen_random_uuid(),
  cita_id        uuid references citas (id) on delete set null,
  paciente_id    uuid not null references pacientes (id),
  odontologo_id  uuid not null references odontologos (id),
  fecha          date not null,
  motivo         text not null default '',
  cie10          text not null default '',
  diagnostico    text not null default '',
  observaciones  text not null default '',
  receta         text not null default ''
);

create table tratamientos (
  id             uuid primary key default gen_random_uuid(),
  paciente_id    uuid not null references pacientes (id),
  odontologo_id  uuid not null references odontologos (id),
  servicio_id    uuid not null references servicios (id),
  descripcion    text not null,
  pieza          text not null default '—',
  fecha          date not null,
  costo          numeric(10,2) not null check (costo >= 0),
  estado         estado_tratamiento not null default 'Pendiente'
);

-- Una fila por diente marcado; los dientes sin fila se consideran 'Sano'
create table odontograma_dientes (
  paciente_id  uuid not null references pacientes (id) on delete cascade,
  pieza        text not null,
  estado       estado_diente not null,
  primary key (paciente_id, pieza)
);

-- ───────── Finanzas ─────────
create sequence pagos_correlativo_seq;

create table pagos (
  id              uuid primary key default gen_random_uuid(),
  paciente_id     uuid not null references pacientes (id),
  tratamiento_id  uuid not null references tratamientos (id),
  concepto        text not null,
  monto           numeric(10,2) not null check (monto > 0),
  metodo          metodo_pago not null,
  fecha           date not null,
  serie           text not null default 'B001',
  correlativo     integer not null default nextval('pagos_correlativo_seq'),
  unique (serie, correlativo)
);
alter sequence pagos_correlativo_seq owned by pagos.correlativo;

-- ───────── Índices sobre claves foráneas y consultas frecuentes ─────────
create index on horarios (odontologo_id);
create index on citas (paciente_id);
create index on citas (odontologo_id, inicio);
create index on recordatorios (cita_id);
create index on atenciones (paciente_id);
create index on atenciones (odontologo_id);
create index on tratamientos (paciente_id);
create index on tratamientos (servicio_id);
create index on pagos (paciente_id);
create index on pagos (tratamiento_id);

-- ───────── Seguridad: RLS activado en todo (sin políticas = nadie accede hasta definirlas) ─────────
alter table servicios            enable row level security;
alter table odontologos          enable row level security;
alter table pacientes            enable row level security;
alter table perfiles             enable row level security;
alter table horarios             enable row level security;
alter table citas                enable row level security;
alter table recordatorios        enable row level security;
alter table atenciones           enable row level security;
alter table tratamientos         enable row level security;
alter table odontograma_dientes  enable row level security;
alter table pagos                enable row level security;
