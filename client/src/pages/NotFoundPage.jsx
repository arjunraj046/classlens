import { Link } from 'react-router';

export default function NotFoundPage() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <Link to="/" className="mt-3 inline-block font-medium text-indigo-600 hover:underline">
        Go to the upload page
      </Link>
    </div>
  );
}
