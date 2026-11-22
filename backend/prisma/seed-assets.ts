import {
  AssetCategory,
  AssetCondition,
  AssetManagedBy,
  AssetMovementType,
  AssetStatus,
  PrismaClient,
  ProcurementStatus,
  RepairStatus,
  RepairType,
} from '@prisma/client';

type SeedAsset = {
  assetCode: string;
  name: string;
  category: AssetCategory;
  type: string;
  brand: string;
  model: string;
  serialNumber: string;
  specifications?: Record<string, string | number>;
  condition: AssetCondition;
  status: AssetStatus;
  purchaseDate: Date;
  notes?: string;
};

export async function seedAssets(
  prisma: PrismaClient,
  userIdByEmail: Record<string, string>,
) {
  const diId = userIdByEmail['it@scot.lk'] ?? userIdByEmail['di@scot.lk'];
  const adminId = userIdByEmail['admin@scot.lk'];
  const cooId = userIdByEmail['coo@scot.lk'];
  const kasunId = userIdByEmail['kasun.rathnayake@scot.lk'];
  const nimalId = userIdByEmail['hod.test@scot.lk'];
  const isuruId = userIdByEmail['isuru.bandara@scot.lk'];
  if (!diId || !adminId || !kasunId || !nimalId) {
    return { assets: 0, assignments: 0, repairs: 0, procurement: 0 };
  }

  const printerTicket = await prisma.ticket.findUnique({
    where: { ticketNo: 'TK-1030' },
    select: { id: true },
  });

  const assets: SeedAsset[] = [
    {
      assetCode: 'IT-LAP-001',
      name: 'Dell Latitude 5540',
      category: AssetCategory.IT,
      type: 'Laptop',
      brand: 'Dell',
      model: 'Latitude 5540',
      serialNumber: 'DL5540-ME-001',
      specifications: {
        processor: 'Intel Core i7-1365U',
        ram: '16GB',
        storage: '512GB SSD',
        display: '15.6" FHD',
      },
      condition: AssetCondition.EXCELLENT,
      status: AssetStatus.ASSIGNED,
      purchaseDate: new Date('2025-03-12'),
      notes: 'Primary laptop for Mechanical Engineering staff.',
    },
    {
      assetCode: 'IT-LAP-002',
      name: 'HP EliteBook 840 G10',
      category: AssetCategory.IT,
      type: 'Laptop',
      brand: 'HP',
      model: 'EliteBook 840 G10',
      serialNumber: 'HP840-DI-002',
      specifications: {
        processor: 'Intel Core i5-1335U',
        ram: '16GB',
        storage: '256GB SSD',
      },
      condition: AssetCondition.GOOD,
      status: AssetStatus.AVAILABLE,
      purchaseDate: new Date('2025-07-01'),
      notes: 'Spare laptop for temporary replacement during repair.',
    },
    {
      assetCode: 'IT-MON-001',
      name: 'Dell P2422H Monitor',
      category: AssetCategory.IT,
      type: 'Monitor',
      brand: 'Dell',
      model: 'P2422H',
      serialNumber: 'DLP2422-001',
      specifications: { size: '24"', resolution: '1920x1080' },
      condition: AssetCondition.GOOD,
      status: AssetStatus.ASSIGNED,
      purchaseDate: new Date('2024-11-18'),
    },
    {
      assetCode: 'IT-MOU-001',
      name: 'Logitech MX Master 3S',
      category: AssetCategory.IT,
      type: 'Mouse',
      brand: 'Logitech',
      model: 'MX Master 3S',
      serialNumber: 'LG-MX3S-001',
      condition: AssetCondition.GOOD,
      status: AssetStatus.AVAILABLE,
      purchaseDate: new Date('2025-01-20'),
    },
    {
      assetCode: 'IT-KB-001',
      name: 'Logitech MX Keys',
      category: AssetCategory.IT,
      type: 'Keyboard',
      brand: 'Logitech',
      model: 'MX Keys',
      serialNumber: 'LG-MXK-001',
      condition: AssetCondition.EXCELLENT,
      status: AssetStatus.AVAILABLE,
      purchaseDate: new Date('2025-01-20'),
    },
    {
      assetCode: 'IT-PRT-001',
      name: 'HP LaserJet Pro M404dn',
      category: AssetCategory.IT,
      type: 'Printer',
      brand: 'HP',
      model: 'LaserJet Pro M404dn',
      serialNumber: 'HP-M404-FIN-001',
      specifications: { type: 'Mono laser', duplex: 'Yes' },
      condition: AssetCondition.FAIR,
      status: AssetStatus.UNDER_REPAIR,
      purchaseDate: new Date('2023-08-09'),
      notes: 'Finance floor printer FIN-P2.',
    },
    {
      assetCode: 'FUR-DSK-001',
      name: 'Godrej Executive Desk',
      category: AssetCategory.NON_IT,
      type: 'Desk',
      brand: 'Godrej',
      model: 'Executive 1600',
      serialNumber: 'GD-DSK-001',
      condition: AssetCondition.GOOD,
      status: AssetStatus.ASSIGNED,
      purchaseDate: new Date('2024-02-15'),
    },
    {
      assetCode: 'FUR-CHR-001',
      name: 'Herman Miller Aeron Chair',
      category: AssetCategory.NON_IT,
      type: 'Chair',
      brand: 'Herman Miller',
      model: 'Aeron Size B',
      serialNumber: 'HM-AER-001',
      condition: AssetCondition.EXCELLENT,
      status: AssetStatus.ASSIGNED,
      purchaseDate: new Date('2024-06-01'),
    },
    {
      assetCode: 'FUR-CAB-001',
      name: 'Steel Filing Cabinet',
      category: AssetCategory.NON_IT,
      type: 'Cabinet',
      brand: 'Damro',
      model: '4-Drawer Steel',
      serialNumber: 'DM-CAB-001',
      condition: AssetCondition.GOOD,
      status: AssetStatus.AVAILABLE,
      purchaseDate: new Date('2023-01-10'),
    },
    {
      assetCode: 'FAC-AC-001',
      name: 'Daikin Split Air Conditioner',
      category: AssetCategory.NON_IT,
      type: 'Air Conditioner',
      brand: 'Daikin',
      model: 'FTKM50',
      serialNumber: 'DK-AC-ME-001',
      specifications: { capacity: '18000 BTU', type: 'Inverter split' },
      condition: AssetCondition.GOOD,
      status: AssetStatus.AVAILABLE,
      purchaseDate: new Date('2024-04-22'),
    },
  ];

  const diDept = await prisma.department.findFirst({
    where: { OR: [{ code: 'DI' }, { name: 'Digital Infrastructure' }] },
    select: { id: true },
  });
  const adminDept = await prisma.department.findFirst({
    where: { OR: [{ code: 'ADM-LOG' }, { name: 'Admin & Logistics' }] },
    select: { id: true },
  });

  let assetCount = 0;
  const assetIdByCode: Record<string, string> = {};

  for (const item of assets) {
    const managedBy =
      item.category === AssetCategory.IT
        ? AssetManagedBy.DI
        : AssetManagedBy.ADMIN;
    const stockDepartmentId =
      item.category === AssetCategory.IT ? diDept?.id ?? null : adminDept?.id ?? null;
    const row = await prisma.asset.upsert({
      where: { assetCode: item.assetCode },
      update: {
        name: item.name,
        category: item.category,
        type: item.type,
        brand: item.brand,
        model: item.model,
        serialNumber: item.serialNumber,
        specifications: item.specifications ?? undefined,
        condition: item.condition,
        status: item.status,
        purchaseDate: item.purchaseDate,
        notes: item.notes ?? null,
        managedBy,
        currentDepartmentId: stockDepartmentId,
      },
      create: {
        assetCode: item.assetCode,
        name: item.name,
        category: item.category,
        type: item.type,
        brand: item.brand,
        model: item.model,
        serialNumber: item.serialNumber,
        specifications: item.specifications ?? undefined,
        condition: item.condition,
        status: item.status,
        purchaseDate: item.purchaseDate,
        notes: item.notes ?? null,
        managedBy,
        currentDepartmentId: stockDepartmentId,
      },
    });
    assetIdByCode[item.assetCode] = row.id;
    assetCount += 1;

    const hasCreated = await prisma.assetMovement.findFirst({
      where: { assetId: row.id, type: AssetMovementType.CREATED },
      select: { id: true },
    });
    if (!hasCreated) {
      await prisma.assetMovement.create({
        data: {
          assetId: row.id,
          type: AssetMovementType.CREATED,
          description: `Asset ${item.assetCode} registered`,
          actorId: item.category === AssetCategory.IT ? diId : adminId,
          metadata: { status: item.status, category: item.category },
        },
      });
    }
  }

  const assignments: Array<{
    assetCode: string;
    userId: string;
    assignedById: string;
    assignedAt: Date;
    isTemporary?: boolean;
    notes?: string;
  }> = [
    {
      assetCode: 'IT-LAP-001',
      userId: kasunId,
      assignedById: diId,
      assignedAt: new Date('2025-03-14T08:30:00'),
      notes: 'Issued to Kasun Rathnayake, ME.',
    },
    {
      assetCode: 'IT-MON-001',
      userId: kasunId,
      assignedById: diId,
      assignedAt: new Date('2025-03-14T08:40:00'),
    },
    {
      assetCode: 'FUR-DSK-001',
      userId: kasunId,
      assignedById: adminId,
      assignedAt: new Date('2024-02-16T09:00:00'),
    },
    {
      assetCode: 'FUR-CHR-001',
      userId: nimalId,
      assignedById: adminId,
      assignedAt: new Date('2024-06-03T09:15:00'),
      notes: 'HOD office chair.',
    },
  ];

  let assignmentCount = 0;
  for (const row of assignments) {
    const assetId = assetIdByCode[row.assetCode];
    if (!assetId) continue;
    const existing = await prisma.assetAssignment.findFirst({
      where: { assetId, userId: row.userId, returnedAt: null },
      select: { id: true },
    });
    if (existing) continue;
    const assignee = await prisma.user.findUnique({
      where: { id: row.userId },
      select: { departmentId: true },
    });
    await prisma.assetAssignment.create({
      data: {
        assetId,
        userId: row.userId,
        assignedById: row.assignedById,
        assignedAt: row.assignedAt,
        isTemporary: row.isTemporary ?? false,
        notes: row.notes ?? null,
      },
    });
    await prisma.asset.update({
      where: { id: assetId },
      data: {
        status: AssetStatus.ASSIGNED,
        ...(assignee?.departmentId
          ? { currentDepartmentId: assignee.departmentId }
          : {}),
      },
    });
    await prisma.assetMovement.create({
      data: {
        assetId,
        type: AssetMovementType.ASSIGNED,
        description: `Assigned ${row.assetCode}`,
        actorId: row.assignedById,
        metadata: { userId: row.userId, isTemporary: row.isTemporary ?? false },
      },
    });
    assignmentCount += 1;
  }

  // Keep currentDepartmentId + AVAILABLE/ASSIGNED in sync with active assignments.
  // Never overwrite UNDER_REPAIR or RETIRED.
  const activeAssignments = await prisma.assetAssignment.findMany({
    where: { returnedAt: null },
    select: {
      assetId: true,
      departmentId: true,
      user: { select: { departmentId: true } },
    },
  });
  const assignedAssetIds = new Set(activeAssignments.map((row) => row.assetId));
  for (const row of activeAssignments) {
    const nextDepartmentId =
      row.departmentId ?? row.user?.departmentId ?? null;
    await prisma.asset.updateMany({
      where: {
        id: row.assetId,
        status: { notIn: [AssetStatus.UNDER_REPAIR, AssetStatus.RETIRED] },
      },
      data: {
        status: AssetStatus.ASSIGNED,
        ...(nextDepartmentId ? { currentDepartmentId: nextDepartmentId } : {}),
      },
    });
  }
  await prisma.asset.updateMany({
    where: {
      id: { notIn: [...assignedAssetIds] },
      status: AssetStatus.ASSIGNED,
    },
    data: { status: AssetStatus.AVAILABLE },
  });

  let repairCount = 0;
  const printerId = assetIdByCode['IT-PRT-001'];
  if (printerId) {
    const existingRepair = await prisma.repairRecord.findFirst({
      where: {
        assetId: printerId,
        faultDescription: {
          contains: 'Faded prints and toner warning',
        },
      },
      select: { id: true },
    });
    if (!existingRepair) {
      const repair = await prisma.repairRecord.create({
        data: {
          assetId: printerId,
          linkedTicketId: printerTicket?.id ?? null,
          reportedById: isuruId ?? diId,
          faultDescription:
            'Faded prints and toner warning on Finance floor printer FIN-P2.',
          repairType: RepairType.INTERNAL,
          status: RepairStatus.IN_PROGRESS,
          startedAt: new Date('2026-10-20T10:30:00'),
          notes: 'Linked to helpdesk ticket TK-1030.',
        },
      });
      await prisma.assetMovement.create({
        data: {
          assetId: printerId,
          type: AssetMovementType.REPAIR_OPENED,
          description: 'Repair opened for IT-PRT-001 (IN_PROGRESS)',
          actorId: diId,
          metadata: { repairId: repair.id, status: RepairStatus.IN_PROGRESS },
        },
      });
      repairCount += 1;
    }
  }

  const mouseId = assetIdByCode['IT-MOU-001'];
  if (mouseId) {
    const existingMouseRepair = await prisma.repairRecord.findFirst({
      where: { assetId: mouseId, status: RepairStatus.COMPLETED },
      select: { id: true },
    });
    if (!existingMouseRepair) {
      await prisma.repairRecord.create({
        data: {
          assetId: mouseId,
          reportedById: kasunId,
          faultDescription: 'Scroll wheel skipped. Replaced the sensor assembly.',
          repairType: RepairType.INTERNAL,
          status: RepairStatus.COMPLETED,
          partsReplaced: [{ name: 'Scroll sensor', quantity: 1 }],
          startedAt: new Date('2026-09-02T09:00:00'),
          completedAt: new Date('2026-09-02T11:30:00'),
          notes: 'Returned to available stock.',
        },
      });
      repairCount += 1;
    }
  }

  let procurementCount = 0;

  const ensureProcurement = async (input: {
    title: string;
    data: Parameters<typeof prisma.procurementRequest.create>[0]['data'];
  }) => {
    const existing = await prisma.procurementRequest.findFirst({
      where: { title: input.title },
      select: { id: true },
    });
    if (existing) return;
    await prisma.procurementRequest.create({ data: input.data });
    procurementCount += 1;
  };

  await ensureProcurement({
    title: 'Dell Latitude laptops for ME staff',
    data: {
      requestedById: diId,
      category: AssetCategory.IT,
      title: 'Dell Latitude laptops for ME staff',
      description:
        'Replace ageing workshop laptops used by Mechanical Engineering lecturers.',
      specifications:
        'Intel Core i7, 16GB RAM, 512GB SSD, 15.6" FHD, 3-year onsite warranty.',
      quantity: 5,
      status: ProcurementStatus.SENT_TO_DI,
      sentToDiAt: new Date('2026-10-20T10:00:00'),
      quotations: {
        create: [
          {
            supplierName: 'Singer Business',
            amount: 1_425_000,
            notes: 'Dell Latitude 5540 bundle, 14-day delivery.',
            isSelected: true,
          },
          {
            supplierName: 'Metropolitan Computers',
            amount: 1_390_000,
            notes: 'Same spec, 21-day delivery, no onsite warranty year 3.',
            isSelected: false,
          },
        ],
      },
    },
  });

  if (printerTicket?.id) {
    await ensureProcurement({
      title: 'HP LaserJet toner and maintenance kit',
      data: {
        requestedById: diId,
        category: AssetCategory.IT,
        linkedTicketId: printerTicket.id,
        title: 'HP LaserJet toner and maintenance kit',
        description:
          'Stock toner and a maintenance kit after repeated FIN-P2 fade reports.',
        specifications: 'HP 59A toner x4, M404 maintenance kit x1.',
        quantity: 1,
        status: ProcurementStatus.PENDING_COO,
        verifiedById: diId,
        verifiedAt: new Date('2026-10-21T11:00:00'),
        sentToDiAt: new Date('2026-10-20T14:00:00'),
        quotations: {
          create: [
            {
              supplierName: 'OfficeWorld',
              amount: 86_500,
              isSelected: true,
              notes: 'Genuine HP consumables, 3-day delivery.',
            },
          ],
        },
      },
    });
  }

  // --- Non-IT (Admin-led) sample requests across the flow ---
  await ensureProcurement({
    title: 'Ergonomic chairs for Staff Lounge',
    data: {
      requestedById: adminId,
      category: AssetCategory.NON_IT,
      title: 'Ergonomic chairs for Staff Lounge',
      description:
        'Replace worn lounge seating used by academic and admin staff between lectures.',
      specifications: 'Mesh back, adjustable lumbar, black, max load 120kg, 5-year frame warranty.',
      quantity: 12,
      status: ProcurementStatus.PENDING,
    },
  });

  await ensureProcurement({
    title: 'Whiteboard and flipchart stands (Block B)',
    data: {
      requestedById: adminId,
      category: AssetCategory.NON_IT,
      title: 'Whiteboard and flipchart stands (Block B)',
      description: 'Teaching aids for Block B classrooms after expansion.',
      specifications: 'Magnetic whiteboard 120×90cm ×6, mobile flipchart easels ×4.',
      quantity: 10,
      status: ProcurementStatus.QUOTATIONS_ADDED,
      quotations: {
        create: [
          {
            supplierName: 'OfficeWorld',
            amount: 185_000,
            notes: 'Includes delivery to Block B stores.',
            isSelected: false,
          },
          {
            supplierName: 'Abans Commercial',
            amount: 172_500,
            notes: '7-day lead time; installation not included.',
            isSelected: true,
          },
        ],
      },
    },
  });

  await ensureProcurement({
    title: 'Industrial vacuum cleaners for Housekeeping',
    data: {
      requestedById: adminId,
      category: AssetCategory.NON_IT,
      title: 'Industrial vacuum cleaners for Housekeeping',
      description: 'Replace two failed units used on lecture-hall carpet areas.',
      specifications: 'Commercial wet/dry 30L, HEPA filter, 2-year warranty.',
      quantity: 2,
      status: ProcurementStatus.PENDING_COO,
      verifiedById: adminId,
      verifiedAt: new Date('2026-11-18T09:30:00'),
      quotations: {
        create: [
          {
            supplierName: 'Damro Facilities',
            amount: 148_000,
            notes: 'Includes spare filter pack.',
            isSelected: true,
          },
          {
            supplierName: 'Singer Business',
            amount: 156_500,
            notes: 'Faster delivery (3 days).',
            isSelected: false,
          },
        ],
      },
    },
  });

  await ensureProcurement({
    title: 'Visitor sofas for Main Reception',
    data: {
      requestedById: adminId,
      category: AssetCategory.NON_IT,
      title: 'Visitor sofas for Main Reception',
      description: 'Refresh reception seating ahead of Open Day.',
      specifications: '3-seater fabric sofa ×2, matching armchair ×2, stain-resistant charcoal.',
      quantity: 4,
      status: ProcurementStatus.APPROVED_BY_COO,
      verifiedById: adminId,
      verifiedAt: new Date('2026-11-10T14:00:00'),
      cooApprovedById: cooId ?? undefined,
      cooApprovedAt: cooId ? new Date('2026-11-12T11:15:00') : undefined,
      quotations: {
        create: [
          {
            supplierName: 'Softlogic Homes',
            amount: 420_000,
            notes: 'Includes delivery and placement.',
            isSelected: true,
          },
          {
            supplierName: 'Abans Commercial',
            amount: 398_000,
            notes: 'Self-collection from Wattala warehouse.',
            isSelected: false,
          },
        ],
      },
    },
  });

  await ensureProcurement({
    title: 'Steel filing cabinets for Admin store',
    data: {
      requestedById: adminId,
      category: AssetCategory.NON_IT,
      title: 'Steel filing cabinets for Admin store',
      description: 'Extra secure storage for archived student files.',
      specifications: '4-drawer lockable steel cabinet, powder-coated grey.',
      quantity: 6,
      status: ProcurementStatus.PURCHASED,
      verifiedById: adminId,
      verifiedAt: new Date('2026-10-28T10:00:00'),
      cooApprovedById: cooId ?? undefined,
      cooApprovedAt: cooId ? new Date('2026-10-30T16:00:00') : undefined,
      purchasedAt: new Date('2026-11-05T13:20:00'),
      quotations: {
        create: [
          {
            supplierName: 'OfficeWorld',
            amount: 216_000,
            notes: 'In stock; delivered to Admin stock room.',
            isSelected: true,
          },
        ],
      },
    },
  });

  return {
    assets: assetCount,
    assignments: assignmentCount,
    repairs: repairCount,
    procurement: procurementCount,
  };
}
