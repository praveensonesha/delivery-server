const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const deliveryController = require('../controllers/deliveryController');
const { authenticate } = require('../middleware/auth');

// Absolute path to the proof-photo directory. It must match the directory the
// static route in src/server.js serves at /uploads — using an absolute path
// (instead of a cwd-relative one) guarantees multer writes exactly where
// express.static reads, regardless of how/where the process is started.
const UPLOAD_DIR = path.join(__dirname, '../uploads');

// Fresh deployments don't ship an empty uploads/ folder — create it up front,
// otherwise multer fails with ENOENT and the photo is never stored/served.
try {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
} catch (err) {
  console.error('Could not create uploads directory:', err);
}

// Configure multer for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'delivery-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: parseInt(process.env.MAX_FILE_SIZE) || 5242880 }, // 5MB default
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Only JPEG, JPG, and PNG images are allowed'));
    }
  }
});

// Staff clients send the proof-of-delivery photo under different field names
// ("image", "photo", "file", …). Accept whichever one arrives instead of
// failing with LIMIT_UNEXPECTED_FILE, then normalise the result into req.file
// so the controller always sees a single uploaded file.
const uploadProofPhoto = (req, res, next) => {
  upload.any()(req, res, (err) => {
    if (err) return next(err);
    if (req.files && req.files.length > 0) {
      req.file = req.files[0];
    }
    next();
  });
};

// All delivery routes require authentication
router.use(authenticate);

router.get('/stats', deliveryController.getStats);
router.get('/', deliveryController.getDeliveries);
router.post('/', deliveryController.createDelivery);
router.get('/:id', deliveryController.getDeliveryById);
router.patch('/:id/pay', deliveryController.markAsPaid);
router.post('/:id/image', uploadProofPhoto, deliveryController.uploadImage);

module.exports = router;