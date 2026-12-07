const pool = require('../config/database');

class PushSubscription {
  // guarda (o actualiza) la suscripcion de un dispositivo para un usuario
  static async upsert(userId, { endpoint, keys }) {
    const { rows } = await pool.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (endpoint)
       DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth
       RETURNING id`,
      [userId, endpoint, keys.p256dh, keys.auth]
    );
    return rows[0];
  }

  static async findByUserId(userId) {
    const { rows } = await pool.query(
      'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1',
      [userId]
    );
    return rows;
  }

  static async deleteByEndpoint(endpoint) {
    await pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [endpoint]);
  }

  static async deleteForUser(userId, endpoint) {
    await pool.query('DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2', [userId, endpoint]);
  }
}

module.exports = PushSubscription;