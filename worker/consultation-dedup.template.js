/**
 * Перед подключением Telegram нужна серверная проверка повторов по requestId.
 * Два параллельных POST могут пройти клиентскую проверку и отправить одну
 * анкету дважды. Резервируйте идентификатор атомарно до обращения к Telegram.
 *
 * Шаблон для общей базы Cloudflare D1. Создайте таблицу один раз при подключении:
 *
 * CREATE TABLE consultation_deliveries (
 *   request_id TEXT PRIMARY KEY NOT NULL,
 *   status TEXT NOT NULL CHECK (status IN ('pending','sent','delivery_unknown','delivery_failed')),
 *   updated_at INTEGER NOT NULL
 * );
 *
 * В worker/api.js после валидации, согласия и проверки настроек оберните
 * единственную попытку отправки в sendConsultationOnce(db, body.requestId, deliver).
 * deliver() возвращает 'sent' после подтверждения Telegram, 'delivery_failed'
 * при явном отказе или 'delivery_unknown' при неопределённом исходе.
 * Полученный статус преобразуйте в существующий HTTP-ответ API.
 * При ошибке БД верните ошибку сервиса без обходной отправки.
 *
 * Таблица хранит только UUID, статус и время. Удаляйте старые записи по
 * updated_at (Unix-секунды) после выбранного срока защиты от повторов.
 * После удаления записи тот же UUID может снова инициировать отправку.
 */
export async function sendConsultationOnce(db, requestId, deliver) {
  const key = requestId.toLowerCase();
  const claim = await db.prepare(`
    INSERT INTO consultation_deliveries (request_id, status, updated_at)
    VALUES (?1, 'pending', unixepoch())
    ON CONFLICT(request_id) DO UPDATE SET status = 'pending', updated_at = unixepoch()
    WHERE consultation_deliveries.status = 'delivery_failed'
  `).bind(key).run();

  if (claim.meta.changes !== 1) {
    const status = await db.prepare(
      'SELECT status FROM consultation_deliveries WHERE request_id = ?1'
    ).bind(key).first('status');
    // Предыдущий обработчик мог прерваться уже после доставки сообщения.
    return status === 'sent' ? 'sent' : 'delivery_unknown';
  }

  let status = 'delivery_unknown';
  try {
    const outcome = await deliver();
    if (outcome === 'sent' || outcome === 'delivery_failed') status = outcome;
  } catch {
    // Если ответ потерялся, повторять отправку автоматически нельзя.
  }
  await db.prepare(`
    UPDATE consultation_deliveries SET status = ?1, updated_at = unixepoch()
    WHERE request_id = ?2
  `).bind(status, key).run();
  return status;
}
