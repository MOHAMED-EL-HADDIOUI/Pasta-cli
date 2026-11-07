"""The API rejects raw bodies before endpoint parsing or buffering."""


def test_oversized_raw_request_body_is_rejected(client):
    response = client.post(
        "/api/v1/auth/register",
        content=b"x" * (1_048_576 + 1),
        headers={"Content-Type": "application/json"},
    )

    assert response.status_code == 413
    assert response.json() == {"detail": "payload too large"}
    assert response.headers["cache-control"] == "no-store"
    assert response.headers.get("x-request-id")
    assert response.headers.get("x-content-type-options") == "nosniff"
