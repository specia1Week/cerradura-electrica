-- Verifica el UID RFID apenas se reporta la lectura, antes de que el ESP32
-- solicite las dos capturas de huella. La restricción UNIQUE existente sigue
-- siendo la última defensa al completar el enrolamiento.
do $migration$
declare
  function_sql text;
  original text;
  replacement text;
begin
  function_sql := pg_catalog.pg_get_functiondef(
    'public.sync_device_commands(uuid,uuid,text,text,jsonb,text,integer)'::pg_catalog.regprocedure
  );
  -- Algunas instalaciones devuelven CRLF desde pg_get_functiondef.
  function_sql := pg_catalog.replace(
    function_sql,
    pg_catalog.chr(13) || pg_catalog.chr(10),
    pg_catalog.chr(10)
  );
  original := $needle$    v_rfid := nullif(btrim(coalesce(p_rfid_uid, '')), '');
    v_slot := coalesce(v_command.fingerprint_slot, p_fingerprint_slot);$needle$;
  replacement := original || $patch$

    -- TARJETA_LEIDA es una validación previa; el ESP32 no captura huella
    -- hasta que esta llamada vuelva con éxito. El conflicto se devuelve
    -- como 409 y el firmware reporta luego el comando como FALLIDO.
    if p_estado = 'EN_CURSO'
       and p_paso = 'TARJETA_LEIDA'
       and v_command.tipo::text = 'ENROLL_USUARIO' then
      if v_rfid is null then
        raise exception using errcode = '22023', message = 'rfid_uid_requerido';
      end if;
      if exists (
        select 1
        from public.credentials as c
        where c.device_id = p_device_id
          and c.tipo::text = 'RFID'
          and pg_catalog.upper(pg_catalog.btrim(c.rfid_uid)) =
              pg_catalog.upper(pg_catalog.btrim(v_rfid))
      ) then
        raise exception using errcode = '23505', message = 'rfid_uid_ya_registrado';
      end if;
    end if;$patch$;

  if pg_catalog.strpos(function_sql, original) = 0 then
    raise exception 'No se encontró el punto de inserción esperado en sync_device_commands';
  end if;

  function_sql := pg_catalog.replace(function_sql, original, replacement);
  execute function_sql;
end;
$migration$;
