-- SIGO · Políticas de acceso (RLS). Reproducen los permisos actuales de la aplicación (PERMISOS en storeContext.ts):
--   admin: todo · recepcion: pacientes, personal y citas · odontologo: citas propias y gestión clínica
--   finanzas: pagos · paciente: solo sus propios datos

-- ───────── Funciones auxiliares (en un esquema no expuesto por la API) ─────────
create schema if not exists private;
grant usage on schema private to authenticated;

create function private.rol_actual() returns rol_usuario
  language sql stable security definer set search_path = ''
  as $$ select rol from public.perfiles where id = (select auth.uid()) and activo $$;

create function private.odontologo_actual() returns uuid
  language sql stable security definer set search_path = ''
  as $$ select odontologo_id from public.perfiles where id = (select auth.uid()) and activo $$;

create function private.paciente_actual() returns uuid
  language sql stable security definer set search_path = ''
  as $$ select paciente_id from public.perfiles where id = (select auth.uid()) and activo $$;

create function private.tiene_rol(variadic roles rol_usuario[]) returns boolean
  language sql stable security definer set search_path = ''
  as $$ select private.rol_actual() = any (roles) $$;

grant execute on all functions in schema private to authenticated;

-- ───────── Catálogos ─────────
create policy servicios_leer     on servicios for select to authenticated using (true);
create policy servicios_escribir on servicios for all    to authenticated
  using (private.tiene_rol('admin')) with check (private.tiene_rol('admin'));

create policy odontologos_leer     on odontologos for select to authenticated using (true);
create policy odontologos_insertar on odontologos for insert to authenticated
  with check (private.tiene_rol('admin', 'recepcion'));
create policy odontologos_editar   on odontologos for update to authenticated
  using (private.tiene_rol('admin', 'recepcion')) with check (private.tiene_rol('admin', 'recepcion'));

create policy horarios_leer     on horarios for select to authenticated using (true);
create policy horarios_insertar on horarios for insert to authenticated
  with check (private.tiene_rol('admin', 'recepcion'));
create policy horarios_borrar   on horarios for delete to authenticated
  using (private.tiene_rol('admin', 'recepcion'));

-- ───────── Usuarios y pacientes ─────────
create policy perfiles_leer   on perfiles for select to authenticated
  using (id = (select auth.uid()) or private.tiene_rol('admin'));
create policy perfiles_editar on perfiles for update to authenticated
  using (private.tiene_rol('admin')) with check (private.tiene_rol('admin'));

create policy pacientes_leer     on pacientes for select to authenticated
  using (private.tiene_rol('admin', 'recepcion', 'odontologo', 'finanzas') or id = private.paciente_actual());
create policy pacientes_insertar on pacientes for insert to authenticated
  with check (private.tiene_rol('admin', 'recepcion'));
create policy pacientes_editar   on pacientes for update to authenticated
  using (private.tiene_rol('admin', 'recepcion', 'odontologo'))
  with check (private.tiene_rol('admin', 'recepcion', 'odontologo'));

-- ───────── Agenda ─────────
create policy citas_leer on citas for select to authenticated using (
  private.tiene_rol('admin', 'recepcion')
  or odontologo_id = private.odontologo_actual()
  or paciente_id = private.paciente_actual()
);
create policy citas_insertar on citas for insert to authenticated with check (
  private.tiene_rol('admin', 'recepcion') or paciente_id = private.paciente_actual()
);
create policy citas_editar on citas for update to authenticated using (
  private.tiene_rol('admin', 'recepcion')
  or odontologo_id = private.odontologo_actual()
  or paciente_id = private.paciente_actual()
) with check (
  private.tiene_rol('admin', 'recepcion')
  or odontologo_id = private.odontologo_actual()
  or paciente_id = private.paciente_actual()
);

-- Quien ve una cita ve sus recordatorios (la subconsulta ya respeta las políticas de citas)
create policy recordatorios_leer     on recordatorios for select to authenticated
  using (exists (select 1 from citas c where c.id = cita_id));
create policy recordatorios_insertar on recordatorios for insert to authenticated
  with check (private.tiene_rol('admin', 'recepcion'));

-- El paciente no ve las citas de otros, pero necesita saber qué horas están ocupadas para reservar
create function public.ocupacion_odontologo(p_odontologo uuid, p_fecha date)
  returns table (inicio timestamp, fin timestamp)
  language sql stable security definer set search_path = ''
  as $$
    select c.inicio, c.fin from public.citas c
    where c.odontologo_id = p_odontologo and c.inicio::date = p_fecha and c.estado <> 'Cancelada'
  $$;
revoke execute on function public.ocupacion_odontologo(uuid, date) from public, anon;
grant  execute on function public.ocupacion_odontologo(uuid, date) to authenticated;

-- ───────── Gestión clínica ─────────
create policy atenciones_leer     on atenciones for select to authenticated
  using (private.tiene_rol('admin', 'odontologo'));
create policy atenciones_insertar on atenciones for insert to authenticated
  with check (private.tiene_rol('admin') or odontologo_id = private.odontologo_actual());

create policy tratamientos_leer     on tratamientos for select to authenticated
  using (private.tiene_rol('admin', 'recepcion', 'odontologo', 'finanzas') or paciente_id = private.paciente_actual());
create policy tratamientos_insertar on tratamientos for insert to authenticated
  with check (private.tiene_rol('admin', 'odontologo'));
create policy tratamientos_editar   on tratamientos for update to authenticated
  using (private.tiene_rol('admin', 'odontologo')) with check (private.tiene_rol('admin', 'odontologo'));

create policy odontograma_leer     on odontograma_dientes for select to authenticated
  using (private.tiene_rol('admin', 'odontologo') or paciente_id = private.paciente_actual());
create policy odontograma_escribir on odontograma_dientes for all to authenticated
  using (private.tiene_rol('admin', 'odontologo')) with check (private.tiene_rol('admin', 'odontologo'));

-- ───────── Finanzas ─────────
create policy pagos_leer     on pagos for select to authenticated
  using (private.tiene_rol('admin', 'recepcion', 'finanzas') or paciente_id = private.paciente_actual());
create policy pagos_insertar on pagos for insert to authenticated
  with check (private.tiene_rol('admin', 'finanzas'));
