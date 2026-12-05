const path = require('path');
const { Sequelize } = require('sequelize');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
require('dotenv').config();

const sequelize = new Sequelize(
  process.env.DB_NAME || 'mocktest_lms',
  process.env.DB_USER || 'root',
  process.env.DB_PASS || '',
  {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 3306,
    dialect: 'mysql',
    logging: process.env.NODE_ENV === 'development' ? (msg) => console.log(`[SQL] ${msg}`) : false,
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
    define: {
      timestamps: true,
      underscored: false,
      charset: 'utf8mb4',
      collate: 'utf8mb4_unicode_ci',
    },
  }
);

const mysql = require('mysql2/promise');

const connectDB = async () => {
  try {
    // 1. Best-effort database creation (shared cPanel MySQL users may lack CREATE privilege)
    try {
      const connection = await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASS || '',
      });
      await connection.query(`CREATE DATABASE IF NOT EXISTS \`${process.env.DB_NAME || 'mocktest_lms'}\`;`);
      await connection.end();
    } catch (createErr) {
      console.warn('ℹ️ Skipping CREATE DATABASE step:', createErr.message);
    }

    // 2. Connect to Sequelize
    await sequelize.authenticate();
    console.log('✅ MySQL connected successfully');

    // 3. Ensure recently added columns exist in existing tables (since alter sync is disabled)
    await ensureSchemaColumns();

    console.log('✅ Database synchronized');
  } catch (err) {
    console.error('❌ MySQL connection error:', err.message);
    process.exit(1);
  }
};

const ensureColumn = async (table, column, definition) => {
  try {
    const [cols] = await sequelize.query(`SHOW COLUMNS FROM \`${table}\` LIKE '${column}'`);
    if (cols.length === 0) {
      await sequelize.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
      console.log(`✅ Added missing column ${table}.${column}`);
      return true;
    }
  } catch (err) {
    console.warn(`ℹ️ Schema check skipped for ${table}.${column}:`, err.message);
  }
  return false;
};

const ensureSchemaColumns = async () => {
  // ExamSeries.linkedExams
  try {
    const [cols] = await sequelize.query("SHOW COLUMNS FROM `exam_series` LIKE 'linkedExams'");
    if (cols.length === 0) {
      try {
        await sequelize.query("ALTER TABLE `exam_series` ADD COLUMN `linkedExams` JSON NULL");
      } catch {
        await sequelize.query("ALTER TABLE `exam_series` ADD COLUMN `linkedExams` TEXT NULL");
      }
      console.log('✅ Added missing column exam_series.linkedExams');
    }
  } catch (err) {
    console.warn('ℹ️ Schema check skipped for exam_series.linkedExams:', err.message);
  }

  // GovernmentJob.jobLevel & GovernmentJob.state
  const addedJobLevel = await ensureColumn('government_jobs', 'jobLevel', "VARCHAR(50) NOT NULL DEFAULT 'Central'");
  await ensureColumn('government_jobs', 'state', 'VARCHAR(100) NULL');
  if (addedJobLevel) {
    try {
      await sequelize.query("UPDATE `government_jobs` SET `jobLevel` = 'State', `state` = 'Bihar' WHERE `category` = 'State PSC' AND (`title` LIKE '%Bihar%' OR `organization` LIKE '%Bihar%' OR `title` LIKE '%BPSC%')");
      await sequelize.query("UPDATE `government_jobs` SET `jobLevel` = 'State' WHERE `category` = 'State PSC' AND `jobLevel` = 'Central'");
    } catch {}
  }

  // Question.questionSet
  await ensureColumn('questions', 'questionSet', 'VARCHAR(100) NULL AFTER `topic`');
};

module.exports = { sequelize, connectDB };
