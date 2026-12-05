// Application controller (C5 submission, C6 tracking).
import * as applicationService from '../services/application.service.js';
import { parsePagination } from '../utils/response.js';
import fs from 'node:fs';
import path from 'node:path';

export async function submitApplication(req, res, next) {
  try {
    // A request without a multipart body leaves req.body undefined; treat it
    // as empty fields so validation answers 400 instead of throwing.
    const body = req.body ?? {};
    const fields = {
      campaignId: body.campaignId,
      positionId: body.positionId,
      studentId: body.studentId,
      fullName: body.fullName,
      email: body.email,
      phone: body.phone,
      motivationStatement: body.motivationStatement,
      availabilitySlotIdsRaw: body.availabilitySlotIds,
    };
    const result = await applicationService.submitApplication(req.user, fields, req.file);
    return res.status(201).json({
      success: true,
      message: 'Application submitted successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function listMyApplications(req, res, next) {
  try {
    const { page, limit } = parsePagination(req.query);
    const result = await applicationService.getMyApplications({
      applicantId: req.user.id,
      status: req.query.status,
      page,
      limit,
    });
    return res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

export async function getApplication(req, res, next) {
  try {
    const outcome = await applicationService.getApplicationDetail(req.params.applicationId, req.user);
    if (outcome.kind === 'NOT_FOUND') {
      return res.status(404).json({
        success: false,
        message: 'Application not found',
        error: { code: 'APPLICATION_NOT_FOUND' },
      });
    }
    if (outcome.kind === 'FORBIDDEN') {
      return res.status(403).json({
        success: false,
        message: 'You cannot access this application',
        error: { code: 'FORBIDDEN' },
      });
    }
    return res.status(200).json({ success: true, data: outcome.data });
  } catch (error) {
    next(error);
  }
}

export async function downloadCv(req, res, next) {
  try {
    const outcome = await applicationService.getApplicationDetail(req.params.applicationId, req.user);
    if (outcome.kind === 'NOT_FOUND') {
      return res.status(404).json({
        success: false,
        message: 'Application not found',
        error: { code: 'APPLICATION_NOT_FOUND' },
      });
    }
    if (outcome.kind === 'FORBIDDEN') {
      return res.status(403).json({
        success: false,
        message: 'You cannot access this application',
        error: { code: 'FORBIDDEN' },
      });
    }

    const data = outcome.data;
    const storagePath = path.join(applicationService.UPLOAD_DIR, outcome.storageName);
    if (!fs.existsSync(storagePath)) {
      return res.status(404).json({
        success: false,
        message: 'CV not found',
        error: { code: 'CV_NOT_FOUND' },
      });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(data.cvFileName)}"`
    );
    return res.status(200).sendFile(storagePath);
  } catch (error) {
    next(error);
  }
}

export async function listApplications(req, res, next) {
  try {
    const { page, limit } = parsePagination(req.query);
    const result = await applicationService.listApplicationsForReview({
      campaignId: req.query.campaignId,
      positionId: req.query.positionId,
      status: req.query.status,
      search: req.query.search,
      sortBy: req.query.sortBy,
      order: req.query.order,
      page,
      limit,
    });
    return res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateScreening(req, res, next) {
  try {
    const data = await applicationService.screenApplication(req.params.applicationId, req.body || {});
    return res.status(200).json({
      success: true,
      message: 'Application screening updated successfully',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getStatistics(req, res, next) {
  try {
    const data = await applicationService.getApplicationStatistics(req.query.campaignId);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function exportApplications(req, res, next) {
  try {
    const csv = await applicationService.exportApplicationsCsv({
      campaignId: req.query.campaignId,
      status: req.query.status,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="applications.csv"');
    return res.status(200).send(csv);
  } catch (error) {
    next(error);
  }
}