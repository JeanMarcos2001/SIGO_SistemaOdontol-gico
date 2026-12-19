drop function public.ocupacion_odontologo(uuid, date);

-- Horas ocupadas de todos los odontólogos desde una fecha: sin datos de pacientes, para que quien reserva vea qué bloques están libres
create function public.ocupacion_agenda(p_desde date)
  returns table (id uuid, odontologo_id uuid, inicio timestamp, fin timestamp)
  language sql stable security definer set search_path = ''
  as $$
    select c.id, c.odontologo_id, c.inicio, c.fin from public.citas c
    where c.inicio >= p_desde and c.estado <> 'Cancelada'
  $$;
revoke execute on function public.ocupacion_agenda(date) from public, anon;
grant  execute on function public.ocupacion_agenda(date) to authenticated;
