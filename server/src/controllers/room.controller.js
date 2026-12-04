import { listRooms } from '../repositories/room.repository.js';

export async function getRooms(_req, res, next) {
  try {
    const data = await listRooms();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}