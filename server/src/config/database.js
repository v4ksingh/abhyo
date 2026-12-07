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

const ensureColumn = async (table, column, definition, fallbackDefinition = null) => {
  try {
    const [cols] = await sequelize.query(`SHOW COLUMNS FROM \`${table}\` LIKE '${column}'`);
    if (cols.length === 0) {
      try {
        await sequelize.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
      } catch (primaryErr) {
        if (fallbackDefinition) {
          await sequelize.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${fallbackDefinition}`);
        } else {
          throw primaryErr;
        }
      }
      console.log(`✅ Added missing column ${table}.${column}`);
      return true;
    }
  } catch (err) {
    console.warn(`ℹ️ Schema check skipped for ${table}.${column}:`, err.message);
  }
  return false;
};

const toMysqlColumnDef = (attr) => {
  const type = attr?.type;
  const key = type?.key;
  if (!key || key === 'VIRTUAL') return null;

  let sqlType = null;
  let fallbackSqlType = null;
  let supportsDefault = true;

  if (key === 'STRING') {
    const len = type._length || type.options?.length || 255;
    sqlType = `VARCHAR(${len})`;
  } else if (key === 'CHAR') {
    const len = type._length || type.options?.length || 36;
    sqlType = `CHAR(${len})`;
  } else if (key === 'UUID') {
    sqlType = 'CHAR(36)';
    supportsDefault = false;
  } else if (key === 'TEXT') {
    const len = String(type._length || type.options?.length || '').toLowerCase();
    sqlType = len === 'long' ? 'LONGTEXT' : len === 'medium' ? 'MEDIUMTEXT' : len === 'tiny' ? 'TINYTEXT' : 'TEXT';
    supportsDefault = false;
  } else if (key === 'JSON' || key === 'JSONB') {
    sqlType = 'JSON';
    fallbackSqlType = 'LONGTEXT';
    supportsDefault = false;
  } else if (key === 'BOOLEAN') {
    sqlType = 'TINYINT(1)';
  } else if (key === 'INTEGER') {
    sqlType = 'INT';
  } else if (key === 'BIGINT') {
    sqlType = 'BIGINT';
  } else if (key === 'FLOAT') {
    sqlType = 'FLOAT';
  } else if (key === 'DOUBLE') {
    sqlType = 'DOUBLE';
  } else if (key === 'DECIMAL') {
    const p = type._precision || 10;
    const s = type._scale ?? 2;
    sqlType = `DECIMAL(${p},${s})`;
  } else if (key === 'DATEONLY') {
    sqlType = 'DATE';
  } else if (key === 'DATE') {
    sqlType = 'DATETIME';
    supportsDefault = false;
  } else if (key === 'ENUM' && Array.isArray(type.values) && type.values.length > 0) {
    const escaped = type.values.map(v => `'${String(v).replace(/'/g, "''")}'`).join(',');
    sqlType = `ENUM(${escaped})`;
  } else {
    return null;
  }

  let defaultClause = ' NULL';
  if (supportsDefault && attr.defaultValue !== undefined && attr.defaultValue !== null) {
    const dv = attr.defaultValue;
    if (typeof dv === 'boolean') {
      defaultClause = `${attr.allowNull === false ? ' NOT NULL' : ' NULL'} DEFAULT ${dv ? 1 : 0}`;
    } else if (typeof dv === 'number' && Number.isFinite(dv)) {
      defaultClause = `${attr.allowNull === false ? ' NOT NULL' : ' NULL'} DEFAULT ${dv}`;
    } else if (typeof dv === 'string') {
      defaultClause = `${attr.allowNull === false ? ' NOT NULL' : ' NULL'} DEFAULT '${dv.replace(/'/g, "''")}'`;
    }
  }

  return {
    primary: `${sqlType}${defaultClause}`,
    fallback: fallbackSqlType ? `${fallbackSqlType}${defaultClause}` : null,
  };
};

const ensureSchemaColumns = async () => {
  // Ensure all models are registered before inspecting attributes
  if (Object.keys(sequelize.models).length === 0) {
    require('../models');
  }

  // Targeted explicit columns (preserving exact defaults & order hints)
  await ensureColumn('exam_series', 'linkedExams', 'JSON NULL', 'TEXT NULL');
  const addedJobLevel = await ensureColumn('government_jobs', 'jobLevel', "VARCHAR(50) NOT NULL DEFAULT 'Central'");
  await ensureColumn('government_jobs', 'state', 'VARCHAR(100) NULL');
  await ensureColumn('government_jobs', 'thumbnailImage', 'VARCHAR(500) NULL');
  await ensureColumn('questions', 'questionSet', 'VARCHAR(100) NULL AFTER `topic`');

  // Auto-add any other missing columns across all registered Sequelize models without altering existing columns/indexes
  for (const model of Object.values(sequelize.models)) {
    const tbl = model.getTableName();
    const tableName = typeof tbl === 'string' ? tbl : tbl?.tableName;
    if (!tableName) continue;

    let existingCols;
    try {
      [existingCols] = await sequelize.query(`SHOW COLUMNS FROM \`${tableName}\``);
    } catch {
      // Table may not exist yet — create table if missing
      try {
        await model.sync();
        console.log(`✅ Created missing table ${tableName}`);
      } catch (syncErr) {
        console.warn(`ℹ️ Skipping table check for ${tableName}:`, syncErr.message);
      }
      continue;
    }

    const existingSet = new Set(existingCols.map(c => String(c.Field).toLowerCase()));
    for (const [attrName, attr] of Object.entries(model.rawAttributes || {})) {
      const colName = attr.field || attrName;
      if (existingSet.has(colName.toLowerCase())) continue;
      const def = toMysqlColumnDef(attr);
      if (!def) continue;
      await ensureColumn(tableName, colName, def.primary, def.fallback);
      existingSet.add(colName.toLowerCase());
    }
  }

  if (addedJobLevel) {
    try {
      await sequelize.query("UPDATE `government_jobs` SET `jobLevel` = 'State', `state` = 'Bihar' WHERE `category` = 'State PSC' AND (`title` LIKE '%Bihar%' OR `organization` LIKE '%Bihar%' OR `title` LIKE '%BPSC%')");
      await sequelize.query("UPDATE `government_jobs` SET `jobLevel` = 'State' WHERE `category` = 'State PSC' AND `jobLevel` = 'Central'");
    } catch {}
  }
};

module.exports = { sequelize, connectDB };
