import { getPool } from '../config/database.js';

export async function listRooms() {
  const { rows } = await getPool().query(
    'SELECT id, name, location FROM rooms ORDER BY id'
  );

  return rows;
}