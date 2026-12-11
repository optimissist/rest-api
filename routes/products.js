const express = require('express');
const db = require('../db');

const productsRouter = express.Router();

const gameSelect = `select console_id, genre_id, character_id, games.id, games.stock, consoles.name as console, genres.type as genre, characters.character as character, games.title as game
       FROM games
       JOIN consoles ON games.console_id = consoles.id
       JOIN genres ON games.genre_id = genres.id
       left join characters on games.character_id = characters.id`;

const consoleSelect = `select consoles.id, consoles.type, consoles.name, consoles.price, consoles.stock from consoles`;

//games + consoles get
productsRouter.get('/', async (req, res) => {
  const { games_console, genre, game } = req.query;

  const gameConditions = [];
  const gameValues = [];

  if (games_console) {
    gameValues.push(games_console);
    gameConditions.push(`consoles.name = $${gameValues.length}`);
  }
  if (genre) {
    gameValues.push(genre);
    gameConditions.push(`genres.type = $${gameValues.length}`);
  }
  if (game) {
    gameValues.push(game);
    gameConditions.push(`games.title = $${gameValues.length}`);
  }
  const gameWhere = gameConditions.length > 0 ? `WHERE ${gameConditions.join(' AND ')}` : '';

  const consoleValues = [];
  let consoleWhere = '';
  if (games_console) {
    consoleValues.push(games_console);
    consoleWhere = `WHERE consoles.name = $1`;
  }

  try {
    const gameResults = await db.query(`${gameSelect} ${gameWhere} ORDER BY games.title`, gameValues);

    let consoleResults = [];
    if (!genre && !game) {
      const result = await db.query(`${consoleSelect} ${consoleWhere} ORDER BY consoles.name`, consoleValues);
      consoleResults = result.rows;
    }

    res.json({ games: gameResults.rows, consoleResults });
  } catch (err) {
    res.status(500).json({ message: 'Could not load catalog' });
  }
});

//games get
productsRouter.get('/games', async (req, res) => {
  const { games_console, genre, game } = req.query;

  const conditions = [];
  const values = [];
  if (games_console) {
    values.push(games_console);
    conditions.push(`consoles.name = $${values.length}`);
  }
  if (genre) {
    values.push(genre);
    conditions.push(`genres.type = $${values.length}`);
  }
  if (game) {
    values.push(game);
    conditions.push(`games.title = $${values.length}`);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const result = await db.query(`${gameSelect} ${where} ORDER BY games.title`, values);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: 'Could not load games' });
  }
});

// GET /products/games/:id
productsRouter.get('/games/:id', async (req, res) => {
  try {
    const result = await db.query(`${gameSelect} WHERE games.id = $1`, [req.params.id]);
    const game = result.rows[0];

    if (game) {
      res.json(game);
    } else {
      res.status(404).json({ message: 'Game not found' });
    }
  } catch (err) {
    res.status(500).json({ message: 'Could not load game' });
  }
});

// POST /products/games
productsRouter.post('/games', async (req, res) => {
  const { title, stock, character_id, genre_id, console_specific, console_id, price } = req.body;

   // title, genre_id, console_id and price: it will throw an error if there is no value in these.
  //for stock and console_specific, 0 and false are real, valid values. A book can be out of stock, and it can be a paperback. ! would turn those away with a 400, so these use === undefined, which only rejects a field that's missing.

  if (!title || !genre_id || !console_id || !price || stock === undefined|| console_specific === undefined) {
    return res.status(400).json({
      message: 'title, genre_id, console_id, price, stock and console_specific are required',
    });
  }

  try {
    const result = await db.query(
      `INSERT INTO games ( title, stock, character_id, genre_id, console_specific, console_id, price)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [ title, stock, character_id ?? null, genre_id, console_specific, console_id, price]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    // 23503: a shelf_id, publisher_id or author_id that doesn't exist
    if (err.code === '23503') {
      return res.status(400).json({ message: 'character_id, genre_id or console_id does not exist' });
    }
    res.status(500).json({ message: 'Could not create game' });
  }
});

// PUT /products/games/:id
// Only the fields sent in the body change. COALESCE keeps the current
// value for any field that comes in as null.
productsRouter.put('/games/:id', async (req, res) => {
  const { title, stock, character_id, genre_id, console_specific, console_id, price } = req.body;

//COALESCE is a SQL function that takes a list of values and returns the first one that isn't null:

  try {
    const result = await db.query(
      `UPDATE games
       SET title = COALESCE($1, title),
           stock = COALESCE($2, stock),
           character_id = COALESCE($3, character_id),
           genre_id = COALESCE($4, genre_id),
           console_specific = COALESCE($5, console_specific),
           console_id = COALESCE($6, console_id),
           price = COALESCE($7, price)
       WHERE id = $8
       RETURNING *`,
      [title ?? null, stock ?? null, character_id ?? null, genre_id ?? null,
       console_specific ?? null, console_id ?? null, price ?? null, req.params.id]
    );
    const game = result.rows[0];

    if (game) {
      res.json(game);
    } else {
      res.status(404).json({ message: 'Game not found' });
    }
  } catch (err) {
    if (err.code === '23503') {
      return res.status(400).json({ message: 'character_id, genre_id or console_id does not exist' });
    }
    res.status(500).json({ message: 'Could not update game' });
  }
});

// DELETE /products/games/:id
productsRouter.delete('/games/:id', async (req, res) => {
  try {
    const result = await db.query('DELETE FROM games WHERE id = $1 RETURNING id', [req.params.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Game not found' });
    }
    res.status(204).send();
  } catch (err) {
    // 23503: the game is still in someone's cart or an order
    if (err.code === '23503') {
      return res.status(409).json({ message: 'Game is in a cart or order and cannot be deleted' });
    }
    res.status(500).json({ message: 'Could not delete Game' });
  }
});

// GET /products/consoles
productsRouter.get('/consoles', async (req, res) => {
      const { type, name, } = req.query;

      const conditions = [];
  const values = [];

        if (type) {
    values.push(type);
    conditions.push(`consoles.type = $${values.length}`);
  }

   if (name) {
    values.push(name);
    conditions.push(`consoles.name = $${values.length}`);
  }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const result = await db.query(`${consoleSelect} ${where} ORDER BY consoles.name`, values);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: 'Could not load consoles' });
  }
});

// GET /products/consoles/:id
productsRouter.get('/consoles/:id', async (req, res) => {
  try {
    const result = await db.query(`${consoleSelect} WHERE consoles.id = $1`, [req.params.id]);
    const consoleResults = result.rows[0];

    if (consoleResults) {
      res.json(consoleResults);
    } else {
      res.status(404).json({ message: 'Console not found' });
    }
  } catch (err) {
    res.status(500).json({ message: 'Could not load console' });
  }
});

// POST /products/consoles
productsRouter.post('/consoles', async (req, res) => {
  const { type, name, price, stock } = req.body;

  if (!type || !name || !price || stock === undefined) {
    return res.status(400).json({ message: 'type, name, price and stock are required' });
  }

  try {
    const result = await db.query(
      `INSERT INTO consoles (type, name, price, stock)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [type, name, price, stock]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: 'Could not create console' });
  }
});

// PUT /products/consoles/:id
productsRouter.put('/consoles/:id', async (req, res) => {
  const { type, name, price, stock } = req.body;

  try {
    const result = await db.query(
      `UPDATE magazines
       SET type = COALESCE($1, type),
           name = COALESCE($2, name),
           price = COALESCE($3, price),
           stock = COALESCE($4, stock),
           publisher_id = COALESCE($5, 
       WHERE id = $5
       RETURNING *`,
      [type ?? null, name ?? null, price ?? null, stock ?? null, req.params.id]
    );
    const console = result.rows[0];

    if (console) {
      res.json(console);
    } else {
      res.status(404).json({ message: 'Console not found' });
    }
  } catch (err) {
    res.status(500).json({ message: 'Could not update console' });
  }
});

// DELETE /products/consoles/:id
productsRouter.delete('/consoles/:id', async (req, res) => {
  try {
    const result = await db.query('DELETE FROM consoles WHERE id = $1 RETURNING id', [req.params.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Console not found' });
    }
    res.status(204).send();
  } catch (err) {
    // 23503: the console is still in someone's cart or an order
    if (err.code === '23503') {
      return res.status(409).json({ message: 'Console is in a cart or order and cannot be deleted' });
    }
    res.status(500).json({ message: 'Could not delete console' });
  }
});

module.exports = productsRouter;