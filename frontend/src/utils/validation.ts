export interface ValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

export function validateMedicine(data: {
  name?: string;
  category?: string;
  batchNumber?: string;
  stockQuantity?: number;
  sellingPrice?: number;
  unitPrice?: number;
  expiryDate?: string;
}): ValidationResult {
  const errors: Record<string, string> = {};

  if (!data.name || data.name.trim().length < 2) {
    errors.name = 'Medicine brand name must be at least 2 characters.';
  }
  if (!data.category) {
    errors.category = 'Therapeutic category is required.';
  }
  if (!data.batchNumber || data.batchNumber.trim().length < 2) {
    errors.batchNumber = 'Batch lot number is required.';
  }
  if (data.stockQuantity === undefined || Number.isNaN(Number(data.stockQuantity)) || Number(data.stockQuantity) < 0) {
    errors.stockQuantity = 'Stock quantity must be a non-negative number.';
  }
  const price = data.unitPrice ?? data.sellingPrice;
  if (price === undefined || Number.isNaN(Number(price)) || Number(price) <= 0) {
    errors.price = 'Unit selling price must be greater than $0.';
  }
  if (!data.expiryDate) {
    errors.expiryDate = 'Expiry date is required.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validatePatient(data: {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  dateOfBirth?: string;
  bloodGroup?: string;
}): ValidationResult {
  const errors: Record<string, string> = {};

  if (!data.firstName || data.firstName.trim().length < 2) {
    errors.firstName = 'First name must be at least 2 characters.';
  }
  if (!data.lastName || data.lastName.trim().length < 2) {
    errors.lastName = 'Last name must be at least 2 characters.';
  }
  if (!data.phone || data.phone.trim().length < 7) {
    errors.phone = 'Valid phone number is required (min 7 digits).';
  }
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    errors.email = 'Please provide a valid email address.';
  }
  if (!data.bloodGroup) {
    errors.bloodGroup = 'Blood group is required.';
  }
  if (!data.dateOfBirth) {
    errors.dateOfBirth = 'Date of birth is required.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateRoom(data: {
  roomNumber?: string;
  roomType?: string;
  floor?: number;
  capacity?: number;
}): ValidationResult {
  const errors: Record<string, string> = {};

  if (!data.roomNumber || data.roomNumber.trim().length < 1) {
    errors.roomNumber = 'Room number/name is required.';
  }
  if (!data.roomType) {
    errors.roomType = 'Room category / ward is required.';
  }
  if (data.floor === undefined || Number.isNaN(Number(data.floor)) || Number(data.floor) < 0) {
    errors.floor = 'Floor number must be 0 or higher.';
  }
  if (data.capacity === undefined || Number.isNaN(Number(data.capacity)) || Number(data.capacity) <= 0) {
    errors.capacity = 'Capacity must be at least 1.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateBed(data: {
  bedNumber?: string;
  roomNumber?: string;
  wardType?: string;
  dailyRate?: number;
}): ValidationResult {
  const errors: Record<string, string> = {};

  if (!data.bedNumber || data.bedNumber.trim().length < 1) {
    errors.bedNumber = 'Bed identifier is required.';
  }
  if (!data.roomNumber || data.roomNumber.trim().length < 1) {
    errors.roomNumber = 'Room assignment is required.';
  }
  if (!data.wardType) {
    errors.wardType = 'Ward classification is required.';
  }
  if (data.dailyRate === undefined || Number.isNaN(Number(data.dailyRate)) || Number(data.dailyRate) < 0) {
    errors.dailyRate = 'Daily tariff rate must be non-negative.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}
