export type InventoryItemKind = 'asset' | 'supply';
export type InventoryCondition = 'good' | 'fair' | 'poor' | 'damaged';
export type InventoryItemStatus = 'active' | 'retired';
export type InventoryAuditStatus = 'open' | 'completed';
export type InventoryDisposalStatus = 'pending' | 'approved' | 'rejected';

export type InventoryItem = {
  id: string;
  kind: InventoryItemKind;
  name: string;
  category: string;
  description: string;
  assetTag: string | null;
  quantity: number;
  unit: string;
  condition: InventoryCondition;
  location: string;
  custodian: string;
  unitValue: number | null;
  acquiredAt: string | null;
  status: InventoryItemStatus;
  createdAt: string;
  updatedAt: string;
};

export type InventoryAudit = {
  id: string;
  itemId: string;
  itemName: string;
  kind: InventoryItemKind;
  assetTag: string | null;
  assignedToId: string;
  assignedToName: string;
  expectedQuantity: number;
  expectedCondition: InventoryCondition;
  expectedLocation: string;
  actualQuantity: number | null;
  actualCondition: InventoryCondition | null;
  actualLocation: string | null;
  status: InventoryAuditStatus;
  dueDate: string;
  notes: string;
  discrepancy: boolean;
  completedAt: string | null;
  createdAt: string;
};

export type InventoryDisposalRequest = {
  id: string;
  itemId: string;
  itemName: string;
  assetTag: string | null;
  reason: string;
  status: InventoryDisposalStatus;
  requestedByName: string;
  decidedByName: string;
  decisionComment: string;
  createdAt: string;
  decidedAt: string | null;
};
