const express = require('express');
const db = require('../db');
const requireLogin = require('../middleware/requireLogin')

const userRouter = express.Router();

userRouter.use(requireLogin);

const userColumns = 'id, first_name, last_name, email_address, address';

userRouter.get('/', async (req, res) => {
    try {
        const results = await db.query(`select ${userColumns} from users order by last_name, first_name`)
        res.json(results.rows);
    } catch (err) {
        res.status(500).json({message: 'Could not load users'})
    }
});

userRouter.get('/:id', async (req, res) => {
    try {
        const result = await db.query(`select ${userColumns} from users where id = $1`, [req.params.id]);
        const user = result.rows[0];
        if (user) {
            res.json(user);
        } else {
            res.status(404).json({message: 'User could not be found'});
        }
    } catch (err) {
        res.status(500).json({message: 'Could not load user'})
    }
})

userRouter.put('/:id', async (req, res) => {
  const { first_name, last_name, email_address, address } = req.body;

  try {
    const result = await db.query(
      `UPDATE users
       SET first_name = COALESCE($1, first_name),
           last_name = COALESCE($2, last_name),
           email_address = COALESCE($3, email_address),
           address = COALESCE($4, address)
       WHERE id = $5
       RETURNING ${userColumns}`,
      [first_name ?? null, last_name ?? null, email_address ?? null, address ?? null, req.params.id]
    );
    const user = result.rows[0];

    if (user) {
      res.json(user);
    } else {
      res.status(404).json({ message: 'User not found' });
    }
  } catch (err) {
    // 23505: the new email already belongs to another user (email is UNIQUE)
    if (err.code === '23505') {
      return res.status(409).json({ message: 'That email already has an account' });
    }
    res.status(500).json({ message: 'Could not update user' });
  }
});

// DELETE /patrons/:id
userRouter.delete('/:id', async (req, res) => {
  try {
    const result = await db.query('DELETE FROM users WHERE id = $1 RETURNING id', [req.params.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ message: 'Could not delete User' });
  }
});

module.exports = userRouter;