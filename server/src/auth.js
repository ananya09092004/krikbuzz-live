
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { db } from './db.js';

const secret = () => process.env.JWT_SECRET || 'dev-only-change-this-secret';
export const hashPassword = (p) => bcrypt.hashSync(p, 10);
export function issueToken(user) {
 return jwt.sign({ id:user.id, role:user.role, name:user.name }, secret(), { expiresIn:'7d' });
}
export function auth(req,res,next) {
 const token = (req.headers.authorization || '').replace(/^Bearer\s+/i,'');
 try {
  if (!token) throw new Error('Missing token');
  req.user = jwt.verify(token, secret());
  next();
 } catch { res.status(401).json({error:'Authentication required'}); }
}
export const adminOnly = (req,res,next) => req.user?.role === 'admin'
 ? next() : res.status(403).json({error:'Admin access required'});
export function publicUser(id) {
 const u = db.prepare('SELECT id,email,name,role FROM users WHERE id=?').get(id);
 return u || null;
}
