export enum UserRole {
  STUDENT = 'student',
  TEACHER = 'teacher',
  ADMIN = 'admin'
}

export interface AppUser {
  uid: string;
  name: string;
  email: string;
  photoURL?: string;
  role: UserRole;
  totalBooksRead: number;
  points: number;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  category: string;
  summaryKannada?: string;
  insideLook?: string;
  coverImageUrl?: string;
  qrCode: string;
  isAvailable: boolean;
  addedAt: any;
}

export interface Transaction {
  id: string;
  bookId: string;
  userId: string;
  userName: string;
  bookTitle: string;
  issueDate: any;
  dueDate: any;
  returnDate?: any;
  status: 'issued' | 'returned' | 'overdue';
}

export interface Review {
  id: string;
  bookId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: any;
}
