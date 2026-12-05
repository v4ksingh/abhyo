const { Op, fn, col } = require('sequelize');
const { sequelize } = require('../config/database');
const { Question } = require('../models');
const csv = require('csv-parser');
const fs = require('fs');

// Ensure `questionSet` column exists in production MySQL where sequelize.sync alter is disabled
let ensureSetColumnPromise = null;
const ensureQuestionSetColumn = async () => {
  if (ensureSetColumnPromise) return ensureSetColumnPromise;
  ensureSetColumnPromise = (async () => {
    try {
      const [cols] = await sequelize.query("SHOW COLUMNS FROM `questions` LIKE 'questionSet'");
      if (cols.length === 0) {
        await sequelize.query("ALTER TABLE `questions` ADD COLUMN `questionSet` VARCHAR(100) NULL AFTER `topic`");
      }
    } catch (err) {
      // Allow retry if initial transient DB error occurs
      ensureSetColumnPromise = null;
      console.warn('[Question Set Column Check]:', err.message);
    }
  })();
  return ensureSetColumnPromise;
};

const normalizeQuestionSet = (val) => {
  if (val === undefined || val === null) return null;
  const trimmed = String(val).trim();
  return trimmed ? trimmed.slice(0, 100) : null;
};

const buildQuestionWhere = ({ subjectId, difficulty, search, questionType, categoryId, questionSet }) => {
  const whereClause = { isActive: true };
  if (subjectId) whereClause.subjectId = subjectId;
  if (categoryId) whereClause.categoryId = categoryId;
  if (difficulty) whereClause.difficulty = difficulty;
  if (questionType) whereClause.questionType = questionType;
  if (search && String(search).trim()) {
    whereClause.questionText = { [Op.like]: `%${String(search).trim()}%` };
  }
  if (questionSet === '__none__') {
    whereClause[Op.or] = [{ questionSet: null }, { questionSet: '' }];
  } else if (questionSet && String(questionSet).trim()) {
    whereClause.questionSet = String(questionSet).trim();
  }
  return whereClause;
};

// ─── List Questions ────────────────────────────────────────
exports.getQuestions = async (req, res) => {
  try {
    await ensureQuestionSetColumn();
    const {
      page = 1,
      limit = 20,
      subjectId,
      difficulty,
      search,
      questionType,
      categoryId,
      questionSet,
      idsOnly,
    } = req.query;

    const whereClause = buildQuestionWhere({
      subjectId,
      difficulty,
      search,
      questionType,
      categoryId,
      questionSet,
    });

    if (idsOnly === 'true' || idsOnly === true) {
      const rows = await Question.findAll({
        where: whereClause,
        attributes: ['id'],
        order: [['createdAt', 'DESC']],
        raw: true,
      });
      return res.json({ success: true, ids: rows.map((r) => r.id), total: rows.length });
    }

    const parsedPage = Math.max(1, parseInt(page, 10) || 1);
    const parsedLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (parsedPage - 1) * parsedLimit;

    const { count, rows } = await Question.findAndCountAll({
      where: whereClause,
      order: [['createdAt', 'DESC']],
      limit: parsedLimit,
      offset,
    });

    res.json({
      success: true,
      data: rows,
      pagination: { total: count, page: parsedPage, limit: parsedLimit },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ─── Get Distinct Question Sets (with Counts) ─────────────
exports.getQuestionSets = async (req, res) => {
  try {
    await ensureQuestionSetColumn();
    const { subjectId, categoryId, difficulty, questionType } = req.query;
    const baseWhere = buildQuestionWhere({ subjectId, categoryId, difficulty, questionType });

    const rows = await Question.findAll({
      where: baseWhere,
      attributes: ['questionSet', [fn('COUNT', col('id')), 'count']],
      group: ['questionSet'],
      raw: true,
    });

    let unassignedCount = 0;
    const sets = [];
    for (const row of rows) {
      const count = parseInt(row.count, 10) || 0;
      const name = row.questionSet ? String(row.questionSet).trim() : '';
      if (!name) {
        unassignedCount += count;
      } else {
        sets.push({ name, count });
      }
    }

    sets.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );

    res.json({ success: true, data: sets, unassignedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ─── Bulk Assign Question Set ─────────────────────────────
exports.bulkAssignSet = async (req, res) => {
  try {
    await ensureQuestionSetColumn();
    const { questionIds, questionSet } = req.body;
    if (!Array.isArray(questionIds) || questionIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one question.' });
    }
    const normalizedSet = normalizeQuestionSet(questionSet);
    const [updatedCount] = await Question.update(
      { questionSet: normalizedSet },
      { where: { id: { [Op.in]: questionIds }, isActive: true } }
    );
    res.json({
      success: true,
      data: { updatedCount, questionSet: normalizedSet },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ─── Get Subjects (Legacy, maps to new /subjects) ───────
exports.getSubjects = async (req, res) => {
  try {
    const { Subject } = require('../models');
    const subjects = await Subject.findAll({ where: { isActive: true }, raw: true });
    // Keep returning strings to not break legacy frontend calls that just need strings,
    // though the frontend gets subjects from /subjects directly for ID matching now.
    res.json({ success: true, data: subjects.map(s => s.name) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ─── Create Question ────────────────────────────────────────
exports.createQuestion = async (req, res) => {
  try {
    await ensureQuestionSetColumn();
    const data = {
      ...req.body,
      questionSet: normalizeQuestionSet(req.body.questionSet),
      createdBy: req.user.id,
    };
    const question = await Question.create(data);
    res.status(201).json({ success: true, data: question });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ─── Update Question ────────────────────────────────────────
exports.updateQuestion = async (req, res) => {
  try {
    await ensureQuestionSetColumn();
    const question = await Question.findByPk(req.params.id);
    if (!question) return res.status(404).json({ error: 'Question not found' });
    const updates = { ...req.body };
    if (Object.prototype.hasOwnProperty.call(req.body, 'questionSet')) {
      updates.questionSet = normalizeQuestionSet(req.body.questionSet);
    }
    await question.update(updates);
    res.json({ success: true, data: question });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ─── Delete Question ────────────────────────────────────────
exports.deleteQuestion = async (req, res) => {
  try {
    const question = await Question.findByPk(req.params.id);
    if (!question) return res.status(404).json({ error: 'Question not found' });
    await question.update({ isActive: false }); // Soft delete
    res.json({ success: true, message: 'Question deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ─── CSV Import ────────────────────────────────────────
exports.importCSV = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'CSV file is required' });

  await ensureQuestionSetColumn();
  const defaultQuestionSet = normalizeQuestionSet(req.body?.questionSet);
  const rows = [];
  fs.createReadStream(req.file.path)
    .pipe(csv({
      mapHeaders: ({ header }) => header.trim().replace(/^\uFEFF/, '')
    }))
    .on('data', (data) => rows.push(data))
    .on('end', async () => {
      let created = 0, errors = 0;
      let lastError = null;
      const batch = [];

      try {
        const { Subject, Category } = require('../models');
        const subjects = await Subject.findAll();
        const categories = await Category.findAll();
        const subjectMap = {};
        subjects.forEach(s => subjectMap[s.name.toLowerCase()] = s.id);
        const categoryMap = {};
        categories.forEach(c => categoryMap[c.name.toLowerCase()] = c.id);

        for (const row of rows) {
          try {
            const options = [
              { label: 'A', text: row.optionA || row.option_a || '', textHindi: row.optionAHindi || row.option_a_hindi || '' },
              { label: 'B', text: row.optionB || row.option_b || '', textHindi: row.optionBHindi || row.option_b_hindi || '' },
              { label: 'C', text: row.optionC || row.option_c || '', textHindi: row.optionCHindi || row.option_c_hindi || '' },
              { label: 'D', text: row.optionD || row.option_d || '', textHindi: row.optionDHindi || row.option_d_hindi || '' },
            ].filter(o => o.text || o.textHindi);

            if ((!row.question && !row.questionHindi && !row.question_hindi) || options.length < 2) { 
              errors++; 
              lastError = 'Missing question text or less than 2 options.';
              continue; 
            }

            const correctAnswer = (row.correctAnswer || row.correct_answer || 'A').toUpperCase();
            if (!['A', 'B', 'C', 'D', 'E'].includes(correctAnswer)) { 
              errors++; 
              lastError = 'Invalid correctAnswer (must be A, B, C, D, or E). Found: ' + correctAnswer;
              continue; 
            }

            // Auto-resolve or Auto-create Subject
            let sId = row.subjectId || null;
            if (!sId && row.subject) {
              const sName = String(row.subject).trim();
              const sKey = sName.toLowerCase();
              if (subjectMap[sKey]) {
                sId = subjectMap[sKey];
              } else {
                const newSub = await Subject.create({ name: sName });
                sId = newSub.id;
                subjectMap[sKey] = newSub.id;
              }
            }

            // Auto-resolve or Auto-create Category
            let cId = row.categoryId || null;
            if (!cId && row.category) {
              const cName = String(row.category).trim();
              const cKey = cName.toLowerCase();
              if (categoryMap[cKey]) {
                cId = categoryMap[cKey];
              } else {
                const newCat = await Category.create({ name: cName });
                cId = newCat.id;
                categoryMap[cKey] = newCat.id;
              }
            }

            batch.push({
              questionText: row.question || '',
              questionTextHindi: row.questionHindi || row.question_hindi || null,
              options,
              correctAnswer,
              subject: row.subject || 'General',
              topic: row.topic || null,
              questionSet: normalizeQuestionSet(
                row.questionSet || row.question_set || row.set || row.setName || row.set_name
              ) || defaultQuestionSet,
              difficulty: row.difficulty || 'medium',
              marks: parseFloat(row.marks) || 1,
              negativeMarks: parseFloat(row.negativeMarks) || 0,
              explanation: row.explanation || null,
              explanationHindi: row.explanationHindi || row.explanation_hindi || null,
              categoryId: cId,
              subjectId: sId,
              createdBy: req.user.id,
            });
          } catch (errInner) { 
            console.error('Row process error:', errInner);
            errors++; 
          }
        }
      } catch (e) {
        console.error('Import maps error:', e);
      }

      if (batch.length > 0) {
        const result = await Question.bulkCreate(batch, { ignoreDuplicates: true });
        created = result.length;
      }

      fs.unlinkSync(req.file.path);
      res.json({ success: true, data: { created, errors, total: rows.length } });
    })
    .on('error', (err) => {
      res.status(500).json({ error: 'CSV parse error: ' + err.message });
    });
};

// ─── Upload Image ────────────────────────────────────────
exports.uploadImage = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No image file provided' });
    const url = `/uploads/${req.file.filename}`;
    res.json({ success: true, data: { url, filename: req.file.filename } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
