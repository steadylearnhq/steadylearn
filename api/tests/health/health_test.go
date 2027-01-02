package health_test

import (
	"bytes"
	"context"
	"encoding/json"
	"log"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"steadylearn-api/src/api/health"
	"steadylearn-api/src/core"
	"steadylearn-api/tests/testutil"
)

// getReady serves GET /health/ready.
func getReady() *httptest.ResponseRecorder {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	health.RegisterHealthRoutes(router)

	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/health/ready", nil))
	return rec
}

// useUnreachableDB points core.DB at a port nothing listens on for the length
// of the test.
func useUnreachableDB(t *testing.T) {
	t.Helper()
	db, err := gorm.Open(postgres.Open("postgres://tester@127.0.0.1:1/unreachable?sslmode=disable"), &gorm.Config{
		DisableAutomaticPing: true,
		Logger:               logger.Default.LogMode(logger.Silent),
	})
	require.NoError(t, err)

	previous := core.DB
	core.DB = db
	t.Cleanup(func() { core.DB = previous })
}

// captureLogs collects what slog writes, one JSON object per line, for the
// length of the test.
func captureLogs(t *testing.T) *bytes.Buffer {
	t.Helper()
	// slog.SetDefault also redirects the log package, and putting the previous
	// logger back doesn't undo that.
	previous, writer, flags := slog.Default(), log.Writer(), log.Flags()
	t.Cleanup(func() {
		slog.SetDefault(previous)
		log.SetOutput(writer)
		log.SetFlags(flags)
	})

	logs := &bytes.Buffer{}
	slog.SetDefault(slog.New(slog.NewJSONHandler(logs, nil)))
	return logs
}

func TestReadyWithTheDatabaseUp(t *testing.T) {
	testutil.UseDB(t)
	logs := captureLogs(t)

	rec := getReady()

	assert.Equal(t, http.StatusOK, rec.Code)
	assert.JSONEq(t, `{"status":"ok","database":"ok"}`, rec.Body.String())
	assert.Empty(t, logs.String())
}

func TestReadyWithTheDatabaseUnreachable(t *testing.T) {
	useUnreachableDB(t)
	logs := captureLogs(t)

	rec := getReady()

	assert.Equal(t, http.StatusServiceUnavailable, rec.Code)
	assert.JSONEq(t, `{"status":"unavailable","database":"unavailable"}`, rec.Body.String())

	var record struct{ Level, Error string }
	require.NoError(t, json.Unmarshal(logs.Bytes(), &record), "exactly one record is logged")
	assert.Equal(t, "ERROR", record.Level)
	assert.Contains(t, record.Error, "database ping failed")
	assert.Contains(t, record.Error, "127.0.0.1", "the cause is logged")
}
