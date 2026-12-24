import { readFileSync } from 'fs';
import { join } from 'path';

describe('staff request query shape', () => {
  const source = readFileSync(
    join(__dirname, 'staff-requests.service.ts'),
    'utf8',
  );

  it('does not run the campus resignation sync on list or detail reads', () => {
    const listMine = source.slice(
      source.indexOf('async listMine'),
      source.indexOf('async createStaffRequest'),
    );
    const listResignations = source.slice(
      source.indexOf('async listResignations'),
      source.indexOf('async getResignation'),
    );
    const getResignation = source.slice(
      source.indexOf('async getResignation'),
      source.indexOf('async initiateWorkHandover'),
    );
    expect(listMine).not.toContain('syncDueResignations');
    expect(listResignations).not.toContain('syncDueResignations');
    expect(getResignation).not.toContain('syncDueResignations');
  });

  it('serializes resignation lists with one holiday lookup', () => {
    const serialize = source.slice(
      source.indexOf('private async serializeResignations'),
      source.indexOf('private async writeResignationCalendar'),
    );
    expect(serialize).toContain('await this.holidayKeys(from, to)');
    expect(serialize.match(/holidayKeys/g)?.length).toBe(1);
  });

  it('loads list resignations without the audit trail', () => {
    expect(source).toContain('include: resignationListInclude');
    expect(source).toContain('include: resignationDetailInclude');
  });

  it('lists HR request documents without file blobs', () => {
    const inbox = source.slice(
      source.indexOf('async listStaffRequests'),
      source.indexOf('async uploadStaffRequestDocument'),
    );
    const files = source.slice(
      source.indexOf('async listStaffRequestFiles'),
      source.indexOf('async getStaffRequestFile'),
    );
    expect(inbox).toContain('staffRequestDocumentMeta');
    expect(inbox).not.toContain('fileUrl: true');
    expect(files).toContain('staffRequestDocumentMeta');
    expect(files).not.toContain('fileUrl: true');
    expect(source).toContain('groupStaffRequestsByEmployee');
  });

  it('books HR meetings with an end time for Sheran and the HR admin', () => {
    const meeting = source.slice(
      source.indexOf('async createHrMeeting'),
      source.indexOf('async submitResignation'),
    );
    expect(meeting).toContain('dto.meetingEndTime');
    expect(meeting).toContain('resolveHrAdmin');
    expect(source).toContain('HR_ADMIN_EMAIL');
    expect(source).toContain('ensureHrAdminMeetingCalendar');
  });

  it('returns assigned assets with one batched write during handover', () => {
    const handover = source.slice(
      source.indexOf('private async confirmAssetHandover'),
      source.indexOf('private async serializeResignations'),
    );
    expect(handover).toContain('assetAssignment.updateMany');
    expect(handover).not.toContain('assetAssignment.update(');
    expect(handover).toContain('assetMovement.createMany');
  });
});
