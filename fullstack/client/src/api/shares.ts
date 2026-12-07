import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';

import type {
  CreateShareRequest,
  CreateShareResponse,
  DeleteShareRequest,
  DeleteShareResponse,
  ShareActiveDetail,
  ShareDetail,
  UpdateShareRequest,
} from '@shared/api.interface';

export async function fetchShare(code: string): Promise<ShareDetail> {
  const response = await axiosForBackend.get<ShareDetail>(
    `/api/shares/${encodeURIComponent(code)}`,
  );
  return response.data;
}

export async function createShare(
  body: CreateShareRequest,
): Promise<CreateShareResponse> {
  const response = await axiosForBackend.post<CreateShareResponse>(
    '/api/shares',
    body,
  );
  return response.data;
}

export async function updateShare(
  code: string,
  body: UpdateShareRequest,
): Promise<ShareActiveDetail> {
  const response = await axiosForBackend.put<ShareActiveDetail>(
    `/api/shares/${encodeURIComponent(code)}`,
    body,
  );
  return response.data;
}

export async function deleteShare(
  code: string,
  body: DeleteShareRequest,
): Promise<DeleteShareResponse> {
  const response = await axiosForBackend.delete<DeleteShareResponse>(
    `/api/shares/${encodeURIComponent(code)}`,
    { data: body },
  );
  return response.data;
}

export async function purgeExpiredShares(): Promise<void> {
  await axiosForBackend.post('/api/shares/purge');
}
