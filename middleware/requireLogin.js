// middleware/requireLogin.js
function requireLogin(req, res, next) {
  if (req.isAuthenticated()) {
    return next();
  }
  res.status(401).json({ message: 'Please sign in' });
}

module.exports = requireLogin;